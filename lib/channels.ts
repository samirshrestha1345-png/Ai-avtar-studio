import type { ChannelStatus, Platform } from './types';

/**
 * Social channel registry. Server-only (reads process.env).
 * A channel is "connected" only when its required env variables exist.
 * Phase 1 does NOT call any platform API, so even a connected channel
 * cannot publish yet. See the publish route for the refusal reason.
 */

const DEFINITIONS: Array<{ platform: Platform; label: string; requiredEnv: string[] }> = [
  { platform: 'youtube', label: 'YouTube', requiredEnv: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'] },
  { platform: 'tiktok', label: 'TikTok', requiredEnv: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'] },
  { platform: 'instagram', label: 'Instagram', requiredEnv: ['META_APP_ID', 'META_APP_SECRET'] },
  { platform: 'facebook', label: 'Facebook', requiredEnv: ['META_APP_ID', 'META_APP_SECRET'] },
];

export function getChannelStatuses(): ChannelStatus[] {
  return DEFINITIONS.map((d) => ({
    platform: d.platform,
    label: d.label,
    requiredEnv: d.requiredEnv,
    // Presence check only. The value is never read, returned, or logged.
    connected: d.requiredEnv.every((k) => Boolean(process.env[k])),
  }));
}
