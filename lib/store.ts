import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { Draft, DraftEvent, DraftKind, DraftStatus, Platform } from './types';
import { assertTransition } from './approval';

/**
 * Phase 1 draft store: a JSON file on the server (data/drafts.json).
 * This is SERVER-ONLY code. Never import it from a 'use client' component.
 * Swap this module for a real database (e.g. Postgres) in a later phase;
 * the rest of the app only calls these functions.
 */

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'drafts.json');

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

export async function createDraft(input: NewDraftInput): Promise<Draft> {
  const all = await readAll();
  const stamp = now();
  const draft: Draft = {
    id: randomUUID(),
    ...input,
    status: 'draft',
    createdAt: stamp,
    updatedAt: stamp,
    approvedBy: null,
    approvedAt: null,
    history: [{ at: stamp, action: 'created' }],
  };
  all.push(draft);
  await writeAll(all);
  return draft;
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
}

/** Records a refused publish attempt so the audit log shows it. */
export async function logPublishAttempt(id: string, reason: string): Promise<void> {
  const all = await readAll();
  const idx = all.findIndex((d) => d.id === id);
  if (idx === -1) return;
  all[idx].history.push({ at: now(), action: 'published_attempt', note: reason });
  all[idx].updatedAt = now();
  await writeAll(all);
}
