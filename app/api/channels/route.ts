import { NextResponse } from 'next/server';
import { getChannelStatuses } from '@/lib/channels';

export const runtime = 'nodejs';

/** Returns connection status only. Secret values are never returned. */
export async function GET() {
  return NextResponse.json({ channels: await getChannelStatuses() });
}
