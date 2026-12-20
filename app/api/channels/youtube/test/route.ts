import { NextResponse } from 'next/server';
import { testConnection } from '@/lib/connectors/youtube';

export const runtime = 'nodejs';

/** Live connection test. Returns the channel title only, never tokens. */
export async function POST() {
  const result = await testConnection();
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
