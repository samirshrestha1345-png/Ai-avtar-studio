import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { Draft, DraftEvent, DraftKind, DraftStatus, Platform } from './types';
import { assertTransition, canDelete, canEdit } from './approval';

/**
 * Draft store: a JSON file on the server (data/drafts.json).
 * This is SERVER-ONLY code. Never import it from a 'use client' component.
 *
 * Every write runs through one queue, so two simultaneous requests cannot read
 * the same file and overwrite each other's change (a read-modify-write race).
 * It is still a single-process file store. Swap it for a real database in a
 * later phase; the rest of the app only calls these functions.
 */

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'drafts.json');

let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Draft[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(raw) as Draft[];
  } catch {
    return [];
  }
}

async function writeAll(drafts: Draft[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(drafts, null, 2), 'utf8');
  await fs.rename(tmp, DATA_FILE); // atomic-ish replace
}

const now = () => new Date().toISOString();

export async function listDrafts(filter?: { status?: DraftStatus }): Promise<Draft[]> {
  const all = await readAll();
  const items = filter?.status ? all.filter((d) => d.status === filter.status) : all;
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDraft(id: string): Promise<Draft | null> {
  const all = await readAll();
  return all.find((d) => d.id === id) ?? null;
}

export interface NewDraftInput {
  title: string;
  kind: DraftKind;
  body: string;
  platform: Platform | null;
  hashtags: string[];
}

function buildDraft(input: NewDraftInput, stamp: string, note?: string): Draft {
  return {
    id: randomUUID(),
    ...input,
    status: 'draft',
    createdAt: stamp,
    updatedAt: stamp,
    approvedBy: null,
    approvedAt: null,
    history: [{ at: stamp, action: 'created', note }],
  };
}

export async function createDraft(input: NewDraftInput): Promise<Draft> {
  return serialize(async () => {
    const all = await readAll();
    const draft = buildDraft(input, now());
    all.push(draft);
    await writeAll(all);
    return draft;
  });
}

/** Saves several drafts in one atomic write ("Save All to Drafts"). */
export async function createDrafts(inputs: NewDraftInput[]): Promise<Draft[]> {
  return serialize(async () => {
    const all = await readAll();
    const stamp = now();
    const created = inputs.map((input) => buildDraft(input, stamp));
    all.push(...created);
    await writeAll(all);
    return created;
  });
}

/**
 * Change a draft's status. Every change is checked against the approval
 * rules and written to the audit history.
 */
export async function transitionDraft(
  id: string,
  to: DraftStatus,
  opts: { approver?: string; note?: string } = {},
): Promise<Draft> {
  return serialize(async () => {
    const all = await readAll();
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Draft not found');

    const draft = all[idx];
    assertTransition(draft.status, to);

    const stamp = now();
    const event: DraftEvent = {
      at: stamp,
      action:
        to === 'pending_review'
          ? 'submitted'
          : to === 'approved'
            ? 'approved'
            : to === 'rejected'
              ? 'rejected'
              : 'published',
      note: opts.note,
    };

    const updated: Draft = {
      ...draft,
      status: to,
      updatedAt: stamp,
      approvedBy: to === 'approved' ? opts.approver ?? null : draft.approvedBy,
      approvedAt: to === 'approved' ? stamp : draft.approvedAt,
      history: [...draft.history, event],
    };

    all[idx] = updated;
    await writeAll(all);
    return updated;
  });
}

export interface DraftEdit {
  title?: string;
  body?: string;
  hashtags?: string[];
  platform?: Platform | null;
}

/** Edits text, hashtags or platform. Only allowed before submission (see approval.ts). */
export async function editDraft(id: string, edit: DraftEdit): Promise<Draft> {
  return serialize(async () => {
    const all = await readAll();
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Draft not found');

    const draft = all[idx];
    if (!canEdit(draft.status)) {
      throw new Error(`A ${draft.status} draft cannot be edited. Only drafts and rejected items can be edited.`);
    }

    const stamp = now();
    const changed = (Object.keys(edit) as Array<keyof DraftEdit>).filter(
      (k) => JSON.stringify(edit[k]) !== JSON.stringify(draft[k]),
    );
    const updated: Draft = {
      ...draft,
      ...edit,
      updatedAt: stamp,
      history: [
        ...draft.history,
        { at: stamp, action: 'edited', note: changed.length ? `Changed: ${changed.join(', ')}` : 'No changes' },
      ],
    };
    all[idx] = updated;
    await writeAll(all);
    return updated;
  });
}

/** Deletes a draft that has never been approved. Refused for pending, approved and published items. */
export async function deleteDraft(id: string): Promise<void> {
  return serialize(async () => {
    const all = await readAll();
    const draft = all.find((d) => d.id === id);
    if (!draft) throw new Error('Draft not found');
    if (!canDelete(draft.status)) {
      throw new Error(`A ${draft.status} draft cannot be deleted, because its review record must be kept.`);
    }
    await writeAll(all.filter((d) => d.id !== id));
  });
}

/** Copies a draft as a NEW draft in status "draft". The original is untouched. */
export async function duplicateDraft(id: string): Promise<Draft> {
  return serialize(async () => {
    const all = await readAll();
    const source = all.find((d) => d.id === id);
    if (!source) throw new Error('Draft not found');
    const copy = buildDraft(
      {
        title: `Copy of ${source.title}`.slice(0, 150),
        kind: source.kind,
        body: source.body,
        platform: source.platform,
        hashtags: source.hashtags,
      },
      now(),
      `Copied from draft ${source.id}`,
    );
    all.push(copy);
    await writeAll(all);
    return copy;
  });
}

/** Records a refused publish attempt so the audit log shows it. */
export async function logPublishAttempt(id: string, reason: string): Promise<void> {
  return serialize(async () => {
    const all = await readAll();
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) return;
    all[idx].history.push({ at: now(), action: 'published_attempt', note: reason });
    all[idx].updatedAt = now();
    await writeAll(all);
  });
}
