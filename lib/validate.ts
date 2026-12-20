import { NextResponse } from 'next/server';
import { DRAFT_KINDS, PLATFORMS, type DraftKind, type Platform } from './types';
import type { DraftEdit, NewDraftInput } from './store';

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

export function asKind(v: unknown): DraftKind | null {
  return typeof v === 'string' && (DRAFT_KINDS as readonly string[]).includes(v) ? (v as DraftKind) : null;
}

export function asHashtags(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim())
    .filter((x) => x.length > 0 && x.length <= 40)
    .slice(0, 30);
}

/** Validates one draft from a request body. Returns null when invalid. */
export function asDraftInput(raw: unknown): NewDraftInput | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const b = raw as Record<string, unknown>;
  const title = asString(b.title, 150);
  const kind = asKind(b.kind);
  const body = asString(b.body, 10_000);
  if (!title || !kind || !body) return null;
  return {
    title,
    kind,
    body,
    platform: b.platform === null || b.platform === undefined ? null : asPlatform(b.platform),
    hashtags: asHashtags(b.hashtags),
  };
}

/** Validates an edit. Only the fields present are changed. Returns null when invalid. */
export function asDraftEdit(raw: unknown): DraftEdit | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const b = raw as Record<string, unknown>;
  const edit: DraftEdit = {};
  if ('title' in b) {
    const title = asString(b.title, 150);
    if (!title) return null;
    edit.title = title;
  }
  if ('body' in b) {
    const body = asString(b.body, 10_000);
    if (!body) return null;
    edit.body = body;
  }
  if ('hashtags' in b) edit.hashtags = asHashtags(b.hashtags);
  if ('platform' in b) {
    if (b.platform === null) edit.platform = null;
    else {
      const platform = asPlatform(b.platform);
      if (!platform) return null;
      edit.platform = platform;
    }
  }
  return Object.keys(edit).length > 0 ? edit : null;
}
