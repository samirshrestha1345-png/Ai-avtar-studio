import { NextResponse } from 'next/server';
import { createDrafts } from '@/lib/store';
import { asDraftInput, badRequest } from '@/lib/validate';

export const runtime = 'nodejs';

const MAX_ITEMS = 40;

/** "Save All to Drafts": every item is validated first, then written in one atomic step. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return badRequest('Body must be JSON.');
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return badRequest('items must be a non-empty array.');
  }
  if (body.items.length > MAX_ITEMS) {
    return badRequest(`At most ${MAX_ITEMS} drafts can be saved at once.`);
  }

  const inputs = [];
  for (let i = 0; i < body.items.length; i++) {
    const input = asDraftInput(body.items[i]);
    if (!input) return badRequest(`Item ${i + 1} is invalid. Check its title, kind and body.`);
    inputs.push(input);
  }

  const drafts = await createDrafts(inputs);
  return NextResponse.json({ drafts, saved: drafts.length }, { status: 201 });
}
