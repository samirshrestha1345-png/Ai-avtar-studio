import { NextResponse } from 'next/server';
import { createDraft, listDrafts } from '@/lib/store';
import type { DraftStatus } from '@/lib/types';
import { asDraftInput, badRequest } from '@/lib/validate';

export const runtime = 'nodejs';

const STATUSES: DraftStatus[] = ['draft', 'pending_review', 'approved', 'rejected', 'published'];

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get('status') as DraftStatus | null;
  if (status && !STATUSES.includes(status)) return badRequest('Unknown status filter.');
  const drafts = await listDrafts(status ? { status } : undefined);
  return NextResponse.json({ drafts });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return badRequest('Body must be JSON.');
  }

  const input = asDraftInput(body);
  if (!input) {
    return badRequest(
      'Check the draft: title (max 150), kind (hook, script, caption, thumbnail, video_plan, seo or voiceover) and body (max 10000) are required.',
    );
  }

  const draft = await createDraft(input);
  return NextResponse.json({ draft }, { status: 201 });
}
