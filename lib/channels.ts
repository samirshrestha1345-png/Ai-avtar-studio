import 'server-only';
import type { ChannelStatus, Platform } from './types';
import { isLinked } from './connectors/token-store';

/**
 * Social channel registry (SERVER-ONLY).
 *  - configured : the owner has set the server env variables
 *  - linked     : an account is authorised and a token is stored
 *  - connected  : configured AND linked
 * Only YouTube has a connector in Phase 2. The others stay not connected.
 */

const DEFINITIONS: Array<{ platform: Platform; label: string; requiredEnv: string[]; hasConnector: boolean }> = [
  { platform: 'youtube', label: 'YouTube', requiredEnv: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'], hasConnector: true },
  { platform: 'tiktok', label: 'TikTok', requiredEnv: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'], hasConnector: false },
  { platform: 'instagram', label: 'Instagram', requiredEnv: ['META_APP_ID', 'META_APP_SECRET'], hasConnector: false },
  { platform: 'facebook', label: 'Facebook', requiredEnv: ['META_APP_ID', 'META_APP_SECRET'], hasConnector: false },
];

export async function getChannelStatuses(): Promise<ChannelStatus[]> {
  return Promise.all(
    DEFINITIONS.map(async (d) => {
      // Presence check only. The values are never read into the response, returned, or logged.
      const configured = d.requiredEnv.every((k) => Boolean(process.env[k]));
      const linked = d.hasConnector ? await isLinked(d.platform) : false;
      return {
        platform: d.platform,
        label: d.label,
        requiredEnv: d.requiredEnv,
        configured,
        linked,
        connected: configured && linked,
      };
    }),
  );
}
