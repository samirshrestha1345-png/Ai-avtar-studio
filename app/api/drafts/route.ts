import { NextResponse } from 'next/server';
import { createDraft, listDrafts } from '@/lib/store';
import type { DraftStatus } from '@/lib/types';
import { asHashtags, asKind, asPlatform, asString, badRequest } from '@/lib/validate';

export const runtime = 'nodejs';

const STATUSES: DraftStatus[] = ['draft', 'pending_review', 'approved', 'rejected', 'published'];

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get('status') as DraftStatus | null;
  if (status && !STATUSES.includes(status)) return badRequest('Unknown status filter.');
  const drafts = await listDrafts(status ? { status } : undefined);
  return NextResponse.json({ drafts });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return badRequest('Body must be JSON.');
  }

  const title = asString(body.title, 150);
  const kind = asKind(body.kind);
  const text = asString(body.body, 10_000);
  if (!title) return badRequest('title is required.');
  if (!kind) return badRequest('kind must be hook, script, caption, thumbnail or video_plan.');
  if (!text) return badRequest('body is required (max 10000 characters).');

  const draft = await createDraft({
    title,
    kind,
    body: text,
    platform: body.platform === null ? null : asPlatform(body.platform),
    hashtags: asHashtags(body.hashtags),
  });
  return NextResponse.json({ draft }, { status: 201 });
}
