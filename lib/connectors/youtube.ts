import 'server-only';
import { getToken, saveToken, type StoredToken } from './token-store';

/**
 * YouTube connector (SERVER-ONLY). Phase 2 scope: link account and read the
 * channel name (read-only scope). Uploading is NOT implemented here.
 *
 * Google endpoints used:
 *  - authorize : https://accounts.google.com/o/oauth2/v2/auth
 *  - token     : https://oauth2.googleapis.com/token
 *  - channels  : https://www.googleapis.com/youtube/v3/channels
 */

export const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

export interface YouTubeConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** Returns the config, or null if the owner has not set the env variables yet. */
export function getYouTubeConfig(): YouTubeConfig | null {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri:
      process.env.YOUTUBE_REDIRECT_URI ?? 'http://localhost:3000/api/auth/youtube/callback',
  };
}

export function buildAuthUrl(cfg: YouTubeConfig, state: string): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', cfg.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', YOUTUBE_SCOPE);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', state);
  return url.toString();
}

async function tokenRequest(body: Record<string, string>): Promise<Response> {
  return fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15_000),
  });
}

export async function exchangeCode(cfg: YouTubeConfig, code: string): Promise<StoredToken> {
  const res = await tokenRequest({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: 'authorization_code',
  });
  if (!res.ok) throw new Error(`Google token exchange failed (HTTP ${res.status}).`);
  const j = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token ?? null,
    expiresAt: Date.now() + j.expires_in * 1000,
    scope: j.scope,
    linkedAccount: null,
    linkedAt: new Date().toISOString(),
  };
}

async function refresh(cfg: YouTubeConfig, token: StoredToken): Promise<StoredToken> {
  if (!token.refreshToken) throw new Error('YouTube link expired. Please connect again.');
  const res = await tokenRequest({
    refresh_token: token.refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    grant_type: 'refresh_token',
  });
  if (!res.ok) throw new Error(`YouTube token refresh failed (HTTP ${res.status}). Please connect again.`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  const updated: StoredToken = {
    ...token,
    accessToken: j.access_token,
    expiresAt: Date.now() + j.expires_in * 1000,
  };
  await saveToken('youtube', updated);
  return updated;
}

/** Returns a valid access token, refreshing it when it is close to expiry. */
export async function getValidAccessToken(): Promise<string> {
  const cfg = getYouTubeConfig();
  if (!cfg) throw new Error('YouTube is not configured on the server.');
  let token = await getToken('youtube');
  if (!token) throw new Error('YouTube is not linked yet.');
  if (token.expiresAt - Date.now() < 60_000) token = await refresh(cfg, token);
  return token.accessToken;
}

/** Connection test: asks YouTube which channel this token belongs to. */
export async function testConnection(): Promise<{ ok: true; channelTitle: string } | { ok: false; reason: string }> {
  try {
    const accessToken = await getValidAccessToken();
    const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, reason: `YouTube API returned HTTP ${res.status}.` };
    const j = (await res.json()) as { items?: Array<{ snippet?: { title?: string } }> };
    const title = j.items?.[0]?.snippet?.title;
    if (!title) return { ok: false, reason: 'No YouTube channel found for this Google account.' };
    return { ok: true, channelTitle: title };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Connection test failed.' };
  }
}
