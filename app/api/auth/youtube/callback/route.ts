import { NextResponse } from 'next/server';
import { exchangeCode, getYouTubeConfig } from '@/lib/connectors/youtube';
import { saveToken } from '@/lib/connectors/token-store';

export const runtime = 'nodejs';

/**
 * Google redirects here after consent. We verify the state cookie, exchange the
 * code on the server, store tokens server-side, and redirect back to /channels.
 * The browser never sees the tokens.
 */
export async function GET(req: Request) {
  const cfg = getYouTubeConfig();
  // Always redirect to our own app origin, never to a value from the query string.
  const back = (flag: string) => {
    const origin = cfg ? new URL(cfg.redirectUri).origin : new URL(req.url).origin;
    const res = NextResponse.redirect(new URL(`/channels?youtube=${flag}`, origin));
    res.cookies.delete({ name: 'yt_oauth_state', path: '/api/auth/youtube' });
    return res;
  };

  if (!cfg) return back('not_configured');

  const url = new URL(req.url);
  if (url.searchParams.get('error')) return back('denied');

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = req.headers
    .get('cookie')
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith('yt_oauth_state='))
    ?.split('=')[1];

  if (!code || !state || !expected || state !== expected) return back('state_mismatch');

  try {
    const token = await exchangeCode(cfg, code);
    await saveToken('youtube', token);
    return back('linked');
  } catch {
    return back('exchange_failed');
  }
}
