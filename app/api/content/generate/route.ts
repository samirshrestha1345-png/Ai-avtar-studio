import { NextResponse } from 'next/server';
import { generateContent } from '@/lib/content';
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

  return NextResponse.json(generateContent({ topic, audience, platform, tone }));
}
