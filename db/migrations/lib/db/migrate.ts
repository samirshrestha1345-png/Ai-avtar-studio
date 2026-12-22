import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

/**
 * Database migration runner (SERVER-ONLY).
 *
 * - Migrations are plain SQL files named NNN_name.sql (for example 001_init.sql).
 * - A PostgreSQL session advisory lock stops two runners from migrating at the same time.
 * - Every statement of one migration (BEGIN, migration SQL, INSERT, COMMIT) runs on
 *   the SAME dedicated connection. A pool must never hand these to different connections.
 * - Each applied migration is recorded in schema_migrations with a SHA-256 checksum.
 * - A migration whose file changed after it was applied is refused.
 * - A failing migration is rolled back and not recorded.
 * - Any situation where the connection may still hold the advisory lock throws
 *   ConnectionUnsafeError. Such a connection must be destroyed, never reused.
 *   runMigrationsWithPool() does this automatically.
 */

export interface MigrationConnection {
  query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}

/** A pool that hands out ONE dedicated connection per call. pg's Pool.connect() fits this. */
export interface MigrationPool {
  connect(): Promise<MigrationConnection & { release(destroy?: boolean): void }>;
}

export interface Migration {
  version: number;
  name: string;
  sql: string;
  checksum: string;
}

export interface MigrationResult {
  applied: number[];
  skipped: number[];
}

/**
 * Thrown when the connection may still hold the advisory lock: the lock query failed
 * or gave an unexpected answer, or the unlock failed. The connection must be destroyed.
 * `originalError` holds the underlying error, or null when there was none.
 */
export class ConnectionUnsafeError extends Error {
  readonly connectionUnsafe = true;
  readonly originalError: unknown;

  constructor(message: string, originalError: unknown) {
    super(message);
    this.name = 'ConnectionUnsafeError';
    this.originalError = originalError;
    // Keeps instanceof working even if the compile target is older than ES2015.
    Object.setPrototypeOf(this, ConnectionUnsafeError.prototype);
  }
}

/** Fixed key for pg_try_advisory_lock. Every migration runner uses the same key. */
export const MIGRATION_LOCK_KEY = 727001;

const FILE_PATTERN = /^(\d{3})_([a-z0-9_]+)\.sql$/;

const CREATE_BOOKKEEPING_TABLE = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version integer PRIMARY KEY,
  name text NOT NULL,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
)`;

export function checksumOf(sql: string): string {
  return createHash('sha256').update(sql, 'utf8').digest('hex');
}

export function parseMigrationFilename(fileName: string): { version: number; name: string } {
  const match = FILE_PATTERN.exec(fileName);
  if (!match) {
    throw new Error(`Invalid migration file name: ${fileName}. Use NNN_name.sql, for example 001_init.sql.`);
  }
  return { version: Number(match[1]), name: match[2] };
}

/** Turns file names and SQL text into sorted migrations. Refuses duplicate versions. */
export function buildMigrations(files: Array<{ fileName: string; sql: string }>): Migration[] {
  const seen = new Set<number>();
  const migrations: Migration[] = files.map(({ fileName, sql }) => {
    const { version, name } = parseMigrationFilename(fileName);
    if (seen.has(version)) {
      throw new Error(`Duplicate migration version ${version}.`);
    }
    seen.add(version);
    return { version, name, sql, checksum: checksumOf(sql) };
  });
  return migrations.sort((a, b) => a.version - b.version);
}

export async function loadMigrationsFromDir(dir: string): Promise<Migration[]> {
  const entries = await fs.readdir(dir);
  const sqlFiles = entries.filter((entry) => entry.endsWith('.sql'));
  const files = await Promise.all(
    sqlFiles.map(async (fileName) => ({
      fileName,
      sql: await fs.readFile(path.join(dir, fileName), 'utf8'),
    })),
  );
  return buildMigrations(files);
}

/**
 * Runs pending migrations on ONE connection, under an advisory lock.
 *
 * - Lock busy (another runner holds it): throws a plain Error. Nothing was changed
 *   and this connection does not hold the lock.
 * - Lock query failed or returned an unexpected value: throws ConnectionUnsafeError.
 *   The lock may have been granted, so the connection must be destroyed.
 * - Unlock failed afterwards: throws ConnectionUnsafeError. The connection must be destroyed.
 * - Migration failed and unlock succeeded: rethrows the original migration error.
 */
export async function runMigrations(
  connection: MigrationConnection,
  migrations: Migration[],
): Promise<MigrationResult> {
  const attempt = await acquireLock(connection);
  if (attempt === 'busy') {
    throw new Error('Another migration run is already in progress. Wait a minute and try again.');
  }

  let outcome: { ok: true; result: MigrationResult } | { ok: false; error: unknown };
  try {
    outcome = { ok: true, result: await applyPendingMigrations(connection, migrations) };
  } catch (error) {
    outcome = { ok: false, error };
  }

  const unlocked = await releaseLock(connection);
  if (!unlocked) {
    const prefix = outcome.ok
      ? 'Migrations were applied, but the advisory lock could not be released.'
      : `Migration failed: ${messageOf(outcome.error)}. The advisory lock could not be released either.`;
    throw new ConnectionUnsafeError(
      `${prefix} Do not reuse this database connection: destroy it.`,
      outcome.ok ? null : outcome.error,
    );
  }

  if (!outcome.ok) throw outcome.error;
  return outcome.result;
}

/**
 * Takes a connection from the pool, runs the migrations on it, and releases it.
 * The connection is returned to the pool ONLY after a fully successful run
 * (lock acquired, migrations applied, lock released). Any error destroys it instead.
 */
export async function runMigrationsWithPool(
  pool: MigrationPool,
  migrations: Migration[],
): Promise<MigrationResult> {
  const connection = await pool.connect();
  let reusable = false;
  try {
    const result = await runMigrations(connection, migrations);
    reusable = true;
    return result;
  } finally {
    connection.release(!reusable);
  }
}

function isTrue(value: unknown): boolean {
  return value === true || value === 't';
}

function isFalse(value: unknown): boolean {
  return value === false || value === 'f';
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}

type LockAttempt = 'acquired' | 'busy';

/**
 * Asks PostgreSQL for the lock. Any failure or unexpected answer is treated as
 * "the lock may now be held", because a network error can happen after the server
 * has granted the lock but before the reply arrives.
 */
async function acquireLock(connection: MigrationConnection): Promise<LockAttempt> {
  let response: { rows: Array<Record<string, unknown>> } | undefined;
  try {
    response = await connection.query('SELECT pg_try_advisory_lock($1) AS locked', [MIGRATION_LOCK_KEY]);
  } catch (error) {
    throw new ConnectionUnsafeError(
      'Could not confirm the migration lock. It may have been granted, so do not reuse this database connection: destroy it.',
      error,
    );
  }

  const value = response?.rows?.[0]?.locked;
  if (isTrue(value)) return 'acquired';
  if (isFalse(value)) return 'busy';

  throw new ConnectionUnsafeError(
    'Unexpected answer to the migration lock query. The lock may have been granted, so do not reuse this database connection: destroy it.',
    new Error(`Unexpected lock response of type ${typeof value}`),
  );
}

/** Returns true only when PostgreSQL confirms that this session released the lock. */
async function releaseLock(connection: MigrationConnection): Promise<boolean> {
  try {
    const result = await connection.query('SELECT pg_advisory_unlock($1) AS unlocked', [MIGRATION_LOCK_KEY]);
    return isTrue(result.rows[0]?.unlocked);
  } catch {
    return false;
  }
}

async function applyPendingMigrations(
  connection: MigrationConnection,
  migrations: Migration[],
): Promise<MigrationResult> {
  await connection.query(CREATE_BOOKKEEPING_TABLE);

  const { rows } = await connection.query('SELECT version, checksum FROM schema_migrations ORDER BY version');
  const appliedChecksums = new Map<number, string>();
  for (const row of rows) {
    appliedChecksums.set(Number(row.version), String(row.checksum));
  }

  const knownVersions = new Set(migrations.map((m) => m.version));
  for (const version of appliedChecksums.keys()) {
    if (!knownVersions.has(version)) {
      throw new Error(`The database has migration ${version}, but the code does not include that file.`);
    }
  }

  const result: MigrationResult = { applied: [], skipped: [] };

  for (const migration of migrations) {
    const existing = appliedChecksums.get(migration.version);

    if (existing !== undefined) {
      if (existing !== migration.checksum) {
        throw new Error(
          `Migration ${migration.version} (${migration.name}) was changed after it was applied. Create a new migration instead.`,
        );
      }
      result.skipped.push(migration.version);
      continue;
    }

    await connection.query('BEGIN');
    try {
      await connection.query(migration.sql);
      await connection.query(
        'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
        [migration.version, migration.name, migration.checksum],
      );
      await connection.query('COMMIT');
    } catch (err) {
      try {
        await connection.query('ROLLBACK');
      } catch {
        // ignore: the original error is more useful
      }
      const reason = err instanceof Error ? err.message : 'unknown error';
      throw new Error(
        `Migration ${migration.version} (${migration.name}) failed and was rolled back: ${reason}`,
      );
    }

    result.applied.push(migration.version);
  }

  return result;
}
