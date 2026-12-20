import { NextResponse } from 'next/server';
import { duplicateDraft } from '@/lib/store';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

/** Reuse a saved draft: copies it as a new draft. The original is not changed. */
export async function POST(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const draft = await duplicateDraft(id);
    return NextResponse.json({ draft }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Copy failed.';
    const status = message === 'Draft not found' ? 404 : 409;
    return NextResponse.json({ error: message }, { status });
  }
}
