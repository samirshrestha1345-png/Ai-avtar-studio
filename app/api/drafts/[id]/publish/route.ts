import { NextResponse } from 'next/server';
import { getDraft, logPublishAttempt } from '@/lib/store';
import { publishBlockReason } from '@/lib/approval';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

/**
 * Publish gate. In Phase 1 this NEVER publishes.
 * It checks approval, the env switch and connector availability, then
 * refuses with a clear reason and records the attempt in the audit log.
 * A real platform call will be added only after its API is connected and tested.
 */
export async function POST(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const draft = await getDraft(id);
  if (!draft) return NextResponse.json({ error: 'Draft not found.' }, { status: 404 });

  const reason = publishBlockReason(draft);
  if (reason) {
    await logPublishAttempt(id, reason);
    return NextResponse.json({ published: false, reason }, { status: 423 });
  }

  // Unreachable in Phase 1: publishBlockReason always returns a reason today.
  return NextResponse.json({ published: false, reason: 'Publisher not implemented.' }, { status: 501 });
}
