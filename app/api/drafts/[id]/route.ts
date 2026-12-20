import { NextResponse } from 'next/server';
import { deleteDraft, editDraft, getDraft, transitionDraft } from '@/lib/store';
import type { DraftStatus } from '@/lib/types';
import { asDraftEdit, asString, badRequest } from '@/lib/validate';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const draft = await getDraft(id);
  if (!draft) return NextResponse.json({ error: 'Draft not found.' }, { status: 404 });
  return NextResponse.json({ draft });
}

/**
 * Human review actions. Each action maps to one allowed status change.
 *  - submit  : draft -> pending_review
 *  - approve : pending_review -> approved   (requires approver name)
 *  - reject  : pending_review -> rejected   (requires a note)
 *  - edit    : changes title, body, hashtags or platform (draft or rejected only)
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return badRequest('Body must be JSON.');
  }

  const action = body.action;
  try {
    if (action === 'submit') {
      const draft = await transitionDraft(id, 'pending_review' satisfies DraftStatus);
      return NextResponse.json({ draft });
    }
    if (action === 'approve') {
      const approver = asString(body.approver, 80);
      if (!approver) return badRequest('approver name is required to approve.');
      const draft = await transitionDraft(id, 'approved', { approver });
      return NextResponse.json({ draft });
    }
    if (action === 'reject') {
      const note = asString(body.note, 500);
      if (!note) return badRequest('A reason (note) is required to reject.');
      const draft = await transitionDraft(id, 'rejected', { note });
      return NextResponse.json({ draft });
    }
    if (action === 'edit') {
      const edit = asDraftEdit(body);
      if (!edit) return badRequest('Nothing valid to change. Check title (max 150), body (max 10000) and platform.');
      const draft = await editDraft(id, edit);
      return NextResponse.json({ draft });
    }
    return badRequest('action must be submit, approve, reject or edit.');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Update failed.';
    return NextResponse.json({ error: message }, { status: 409 });
  }
}

/** Deletes a draft that was never approved. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    await deleteDraft(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Delete failed.';
    const status = message === 'Draft not found' ? 404 : 409;
    return NextResponse.json({ error: message }, { status });
  }
}
