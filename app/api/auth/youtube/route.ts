import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { buildAuthUrl, getYouTubeConfig } from '@/lib/connectors/youtube';

export const runtime = 'nodejs';

/** Starts the Google OAuth flow. Sets a short-lived, httpOnly state cookie (CSRF protection). */
export async function GET(req: Request) {
  const cfg = getYouTubeConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: 'YouTube is not configured. Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET on the server.' },
      { status: 503 },
    );
  }

  const state = randomBytes(24).toString('hex');
  const res = NextResponse.redirect(buildAuthUrl(cfg, state));
  res.cookies.set('yt_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: new URL(req.url).protocol === 'https:',
    path: '/api/auth/youtube',
    maxAge: 600,
  });
  return res;
}
