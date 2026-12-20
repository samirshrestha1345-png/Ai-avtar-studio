import { NextResponse } from 'next/server';
import { clearToken } from '@/lib/connectors/token-store';

export const runtime = 'nodejs';

/** Removes the stored YouTube token from the server. */
export async function POST() {
  await clearToken('youtube');
  return NextResponse.json({ linked: false });
}
