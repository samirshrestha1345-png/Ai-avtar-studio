import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import type { Platform } from '@/lib/types';

/**
 * OAuth token storage (SERVER-ONLY).
 *
 * Tokens are written to data/connectors.json with file mode 0600 (owner-only).
 * Tokens are never sent to the browser and never logged.
 * data/ is git-ignored. For production, move this to an encrypted secret
 * store or a database with encryption at rest (planned for a later phase).
 */

export interface StoredToken {
  accessToken: string;
  refreshToken: string | null;
  /** Epoch milliseconds when the access token expires. */
  expiresAt: number;
  scope: string;
  linkedAccount: string | null;
  linkedAt: string;
}

type Store = Partial<Record<Platform, StoredToken>>;

const FILE = path.join(process.cwd(), 'data', 'connectors.json');

async function read(): Promise<Store> {
  try {
    return JSON.parse(await fs.readFile(FILE, 'utf8')) as Store;
  } catch {
    return {};
  }
}

async function write(store: Store): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true, mode: 0o700 });
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  await fs.rename(tmp, FILE);
}

export async function getToken(platform: Platform): Promise<StoredToken | null> {
  return (await read())[platform] ?? null;
}

export async function saveToken(platform: Platform, token: StoredToken): Promise<void> {
  const store = await read();
  store[platform] = token;
  await write(store);
}

export async function clearToken(platform: Platform): Promise<void> {
  const store = await read();
  delete store[platform];
  await write(store);
}

export async function isLinked(platform: Platform): Promise<boolean> {
  return Boolean(await getToken(platform));
}
