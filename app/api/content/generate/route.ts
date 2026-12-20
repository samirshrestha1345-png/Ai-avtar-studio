import { NextResponse } from 'next/server';
import { getAiProvider } from '@/lib/ai/provider';
import { PLATFORMS, type Platform } from '@/lib/types';
import { asString, badRequest } from '@/lib/validate';

export const runtime = 'nodejs';

const TONES = ['educational', 'bold', 'friendly'] as const;

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return badRequest('Body must be JSON.');
  }

  const topic = asString(body.topic, 120);
  const audience = asString(body.audience, 120);
  const platform = body.platform as Platform;
  const tone = body.tone as (typeof TONES)[number];

  if (!topic) return badRequest('topic is required (max 120 characters).');
  if (!audience) return badRequest('audience is required (max 120 characters).');
  if (!PLATFORMS.includes(platform)) return badRequest('platform must be youtube, tiktok, instagram or facebook.');
  if (!TONES.includes(tone)) return badRequest('tone must be educational, bold or friendly.');

  try {
    const pack = await getAiProvider().generate({ topic, audience, platform, tone });
    return NextResponse.json(pack);
  } catch (err) {
    // Show the safe, short message only. Never leak keys or upstream bodies.
    const message = err instanceof Error ? err.message : 'Generation failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
