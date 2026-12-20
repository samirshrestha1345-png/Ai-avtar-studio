import { NextResponse } from 'next/server';
import { PLATFORMS, type DraftKind, type Platform } from './types';

/** Small, dependency-free input checks for API routes. */

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function asString(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  if (t.length === 0 || t.length > max) return null;
  return t;
}

export function asPlatform(v: unknown): Platform | null {
  return typeof v === 'string' && (PLATFORMS as string[]).includes(v) ? (v as Platform) : null;
}

const KINDS: DraftKind[] = ['hook', 'script', 'caption', 'thumbnail', 'video_plan'];
export function asKind(v: unknown): DraftKind | null {
  return typeof v === 'string' && (KINDS as string[]).includes(v) ? (v as DraftKind) : null;
}

export function asHashtags(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim())
    .filter((x) => x.length > 0 && x.length <= 40)
    .slice(0, 30);
}
