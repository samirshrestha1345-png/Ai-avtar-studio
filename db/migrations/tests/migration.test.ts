import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import {
  buildMigrations,
  checksumOf,
  ConnectionUnsafeError,
  loadMigrationsFromDir,
  parseMigrationFilename,
  runMigrations,
  runMigrationsWithPool,
  type MigrationConnection,
  type MigrationPool,
} from '../lib/db/migrate';

interface LogEntry {
  connId: number;
  sql: string;
}

type LockMode =
  | 'normal'
  /** The lock query fails before the server grants the lock. */
  | 'throw'
  /** The server grants the lock, but the reply is lost (network error). */
  | 'throw-after-acquire'
  /** The server grants the lock, but the reply has an unexpected shape. */
  | 'unexpected';

/**
 * Fake PostgreSQL. Models: a session advisory lock, per-connection transactions
 * (uncommitted rows are invisible to other connections), and a statement log.
 */
class FakeDatabase {
  readonly applied = new Map<number, { name: string; checksum: string }>();
  readonly log: LogEntry[] = [];
  lockOwner: number | null = null;
  failOn: string | null = null;
  /** 'ok' = unlock works; 'throw' = unlock query errors; 'false' = unlock returns false. */
  unlockMode: 'ok' | 'throw' | 'false' = 'ok';
  lockMode: LockMode = 'normal';
  private nextId = 1;

  newConnection(): FakeConnection {
    return new FakeConnection(this, this.nextId++);
  }
}

class FakeConnection implements MigrationConnection {
  released = false;
  destroyed = false;
  private inTransaction = false;
  private pending: Array<{ version: number; name: string; checksum: string }> = [];

  constructor(
    private readonly db: FakeDatabase,
    readonly id: number,
  ) {}

  async query(sql: string, params: unknown[] = []): Promise<{ rows: Array<Record<string, unknown>> }> {
    // Yield so that concurrent runners can interleave, as they would on a real network.
    await new Promise((resolve) => setImmediate(resolve));
    this.db.log.push({ connId: this.id, sql });

    if (sql.startsWith('SELECT pg_try_advisory_lock')) {
      if (this.db.lockMode === 'throw') {
        throw new Error('simulated network error before the lock was granted');
      }
      const free = this.db.lockOwner === null;
      if (free) this.db.lockOwner = this.id;
      if (this.db.lockMode === 'throw-after-acquire') {
        throw new Error('simulated network error after the lock was granted');
      }
      if (this.db.lockMode === 'unexpected') {
        return { rows: [{ locked: 'maybe' }] };
      }
      return { rows: [{ locked: free }] };
    }
    if (sql.startsWith('SELECT pg_advisory_unlock')) {
      if (this.db.unlockMode === 'throw') throw new Error('simulated unlock failure');
      if (this.db.unlockMode === 'false') return { rows: [{ unlocked: false }] };
      if (this.db.lockOwner === this.id) this.db.lockOwner = null;
      return { rows: [{ unlocked: true }] };
    }
    if (sql.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations')) {
      return { rows: [] };
    }
    if (sql.startsWith('SELECT version, checksum FROM schema_migrations')) {
      const rows = [...this.db.applied.entries()].map(([version, value]) => ({
        version,
        checksum: value.checksum,
      }));
      return { rows };
    }
    if (sql === 'BEGIN') {
      this.inTransaction = true;
      this.pending = [];
      return { rows: [] };
    }
    if (sql === 'COMMIT') {
      for (const row of this.pending) {
        this.db.applied.set(row.version, { name: row.name, checksum: row.checksum });
      }
      this.pending = [];
      this.inTransaction = false;
      return { rows: [] };
    }
    if (sql === 'ROLLBACK') {
      this.pending = [];
      this.inTransaction = false;
      return { rows: [] };
    }
    if (sql.startsWith('INSERT INTO schema_migrations')) {
      if (!this.inTransaction) throw new Error('bookkeeping insert outside a transaction');
      this.pending.push({
        version: Number(params[0]),
        name: String(params[1]),
        checksum: String(params[2]),
      });
      return { rows: [] };
    }

    // Anything else is migration SQL.
    if (this.db.failOn && sql.includes(this.db.failOn)) {
      throw new Error('simulated SQL failure');
    }
    return { rows: [] };
  }

  release(destroy?: boolean): void {
    this.released = true;
    this.destroyed = destroy === true;
    // Closing a connection drops its session lock.
    if (this.destroyed && this.db.lockOwner === this.id) this.db.lockOwner = null;
  }
}

function poolOf(db: FakeDatabase): { pool: MigrationPool; connections: FakeConnection[] } {
  const connections: FakeConnection[] = [];
  const pool: MigrationPool = {
    async connect() {
      const connection = db.newConnection();
      connections.push(connection);
      return connection;
    },
  };
  return { pool, connections };
}

const SAMPLE = [
  { fileName: '001_init.sql', sql: 'CREATE TABLE a (id int);' },
  { fileName: '002_jobs.sql', sql: 'CREATE TABLE jobs (id int);' },
];

test('parseMigrationFilename accepts NNN_name.sql only', () => {
  assert.deepEqual(parseMigrationFilename('001_init.sql'), { version: 1, name: 'init' });
  assert.deepEqual(parseMigrationFilename('042_add_media_table.sql'), { version: 42, name: 'add_media_table' });
  assert.throws(() => parseMigrationFilename('1_init.sql'), /Invalid migration file name/);
  assert.throws(() => parseMigrationFilename('001_Init.sql'), /Invalid migration file name/);
  assert.throws(() => parseMigrationFilename('001_init.txt'), /Invalid migration file name/);
  assert.throws(() => parseMigrationFilename('../001_init.sql'), /Invalid migration file name/);
});

test('buildMigrations sorts by version and refuses duplicate versions', () => {
  const migrations = buildMigrations([
    { fileName: '002_jobs.sql', sql: 'b' },
    { fileName: '001_init.sql', sql: 'a' },
  ]);
  assert.deepEqual(migrations.map((m) => m.version), [1, 2]);

  assert.throws(
    () =>
      buildMigrations([
        { fileName: '001_init.sql', sql: 'a' },
        { fileName: '001_other.sql', sql: 'b' },
      ]),
    /Duplicate migration version 1/,
  );
});

test('checksum is stable and changes when the SQL changes', () => {
  assert.equal(checksumOf('SELECT 1;'), checksumOf('SELECT 1;'));
  assert.notEqual(checksumOf('SELECT 1;'), checksumOf('SELECT 2;'));
  assert.match(checksumOf('SELECT 1;'), /^[a-f0-9]{64}$/);
});

test('runMigrations applies pending migrations in order, once', async () => {
  const db = new FakeDatabase();
  const conn = db.newConnection();
  const migrations = buildMigrations(SAMPLE);

  const first = await runMigrations(conn, migrations);
  assert.deepEqual(first.applied, [1, 2]);
  assert.deepEqual(first.skipped, []);

  const second = await runMigrations(conn, migrations);
  assert.deepEqual(second.applied, []);
  assert.deepEqual(second.skipped, [1, 2]);
  assert.deepEqual([...db.applied.keys()], [1, 2]);
});

test('the advisory lock is released after a successful run', async () => {
  const db = new FakeDatabase();
  await runMigrations(db.newConnection(), buildMigrations(SAMPLE));
  assert.equal(db.lockOwner, null);
});

test('a changed migration file is refused before any transaction starts', async () => {
  const db = new FakeDatabase();
  const original = buildMigrations(SAMPLE);
  db.applied.set(1, { name: 'init', checksum: original[0].checksum });

  const edited = buildMigrations([
    { fileName: '001_init.sql', sql: 'CREATE TABLE a (id bigint);' },
    { fileName: '002_jobs.sql', sql: 'CREATE TABLE jobs (id int);' },
  ]);

  await assert.rejects(runMigrations(db.newConnection(), edited), /was changed after it was applied/);
  assert.equal(
    db.log.some((entry) => entry.sql === 'BEGIN'),
    false,
    'no transaction may start when a checksum mismatch is found',
  );
  assert.equal(db.lockOwner, null);
});

test('a database with a migration the code does not know is refused', async () => {
  const db = new FakeDatabase();
  db.applied.set(9, { name: 'future', checksum: 'x' });
  await assert.rejects(
    runMigrations(db.newConnection(), buildMigrations(SAMPLE)),
    /does not include that file/,
  );
});

test('a failing migration is rolled back, not recorded, and the lock is freed', async () => {
  const db = new FakeDatabase();
  db.failOn = 'CREATE TABLE jobs';
  const migrations = buildMigrations(SAMPLE);

  await assert.rejects(
    runMigrations(db.newConnection(), migrations),
    /Migration 2 \(jobs\) failed and was rolled back/,
  );

  assert.ok(db.log.some((entry) => entry.sql === 'ROLLBACK'), 'the failed transaction must be rolled back');
  assert.deepEqual([...db.applied.keys()], [1], 'migration 1 committed; migration 2 must not be recorded');
  assert.equal(db.lockOwner, null);
});

test('a migration error with a successful unlock is rethrown as the original error, not as ConnectionUnsafeError', async () => {
  const db = new FakeDatabase();
  db.failOn = 'CREATE TABLE jobs';

  await assert.rejects(runMigrations(db.newConnection(), buildMigrations(SAMPLE)), (err: unknown) => {
    assert.equal(err instanceof ConnectionUnsafeError, false);
    assert.match((err as Error).message, /rolled back/);
    return true;
  });
});

test('after a rollback, the fixed migration can be applied on a later run', async () => {
  const db = new FakeDatabase();
  const migrations = buildMigrations(SAMPLE);

  db.failOn = 'CREATE TABLE jobs';
  await assert.rejects(runMigrations(db.newConnection(), migrations));

  db.failOn = null;
  const retry = await runMigrations(db.newConnection(), migrations);
  assert.deepEqual(retry.applied, [2]);
  assert.deepEqual(retry.skipped, [1]);
  assert.deepEqual([...db.applied.keys()], [1, 2]);
});

test('the error message does not echo the SQL body', async () => {
  const db = new FakeDatabase();
  db.failOn = 'CREATE TABLE jobs';
  await assert.rejects(runMigrations(db.newConnection(), buildMigrations(SAMPLE)), (err: Error) => {
    assert.equal(err.message.includes('CREATE TABLE jobs'), false);
    return true;
  });
});

test('BEGIN, migration SQL, INSERT and COMMIT all run in order on one connection', async () => {
  const db = new FakeDatabase();
  const { pool, connections } = poolOf(db);

  await runMigrationsWithPool(pool, buildMigrations(SAMPLE));

  assert.equal(connections.length, 1, 'the pool must hand out exactly one connection for the run');
  const connId = connections[0].id;
  const sequence = db.log
    .filter((entry) => entry.connId === connId)
    .map((entry) => entry.sql)
    .filter(
      (sql) =>
        sql === 'BEGIN' ||
        sql === 'COMMIT' ||
        sql.startsWith('INSERT INTO schema_migrations') ||
        sql === 'CREATE TABLE a (id int);' ||
        sql === 'CREATE TABLE jobs (id int);',
    )
    .map((sql) => (sql.startsWith('INSERT INTO schema_migrations') ? 'INSERT' : sql));

  assert.deepEqual(sequence, [
    'BEGIN',
    'CREATE TABLE a (id int);',
    'INSERT',
    'COMMIT',
    'BEGIN',
    'CREATE TABLE jobs (id int);',
    'INSERT',
    'COMMIT',
  ]);
});

test('two runners at the same time: one applies, the other is refused, nothing is applied twice', async () => {
  const db = new FakeDatabase();
  const migrations = buildMigrations(SAMPLE);

  const results = await Promise.allSettled([
    runMigrations(db.newConnection(), migrations),
    runMigrations(db.newConnection(), migrations),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

  assert.equal(fulfilled.length, 1, 'exactly one runner must succeed');
  assert.equal(rejected.length, 1, 'exactly one runner must be refused');
  assert.match(rejected[0].reason.message, /already in progress/);
  assert.equal(rejected[0].reason instanceof ConnectionUnsafeError, false, 'a busy lock is not an unsafe connection');
  assert.deepEqual([...db.applied.keys()], [1, 2]);
  assert.equal(db.lockOwner, null);
});

test('a busy lock is a plain error, not ConnectionUnsafeError, and changes nothing', async () => {
  const db = new FakeDatabase();
  db.lockOwner = 999;

  await assert.rejects(runMigrations(db.newConnection(), buildMigrations(SAMPLE)), (err: unknown) => {
    assert.equal(err instanceof ConnectionUnsafeError, false);
    assert.match((err as Error).message, /already in progress/);
    return true;
  });
  assert.equal(db.applied.size, 0);
  assert.equal(db.lockOwner, 999, 'a lock held by someone else must not be released');
});

test('lock query fails before the lock is granted: ConnectionUnsafeError keeps the original error', async () => {
  const db = new FakeDatabase();
  db.lockMode = 'throw';

  await assert.rejects(runMigrations(db.newConnection(), buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    assert.equal(err.connectionUnsafe, true);
    assert.ok(err.originalError instanceof Error);
    assert.match((err.originalError as Error).message, /before the lock was granted/);
    assert.match(err.message, /Do not reuse this database connection/);
    return true;
  });

  assert.equal(db.log.some((entry) => entry.sql === 'BEGIN'), false, 'no migration may start');
  assert.equal(db.applied.size, 0);
});

test('lock query fails after the server granted the lock: connection is marked unsafe and still holds the lock', async () => {
  const db = new FakeDatabase();
  db.lockMode = 'throw-after-acquire';
  const conn = db.newConnection();

  await assert.rejects(runMigrations(conn, buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    assert.match((err.originalError as Error).message, /after the lock was granted/);
    return true;
  });

  assert.equal(db.lockOwner, conn.id, 'the server did grant the lock, so the connection must be destroyed');
  assert.equal(db.applied.size, 0);
});

test('unexpected lock response: ConnectionUnsafeError, and the connection holds the lock', async () => {
  const db = new FakeDatabase();
  db.lockMode = 'unexpected';
  const conn = db.newConnection();

  await assert.rejects(runMigrations(conn, buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    assert.match((err.originalError as Error).message, /Unexpected lock response/);
    assert.match(err.message, /Do not reuse this database connection/);
    return true;
  });

  assert.equal(db.lockOwner, conn.id);
  assert.equal(db.applied.size, 0);
});

test('a lock query with no rows is treated as unexpected, not as success', async () => {
  const db = new FakeDatabase();
  const conn = db.newConnection();
  const original = conn.query.bind(conn);
  conn.query = async (sql: string, params?: unknown[]) => {
    if (sql.startsWith('SELECT pg_try_advisory_lock')) return { rows: [] };
    return original(sql, params);
  };

  await assert.rejects(runMigrations(conn, buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    return true;
  });
  assert.equal(db.log.some((entry) => entry.sql === 'BEGIN'), false);
});

test('runMigrations: unlock failure after a successful migration throws ConnectionUnsafeError and keeps the migrations applied', async () => {
  const db = new FakeDatabase();
  db.unlockMode = 'throw';
  const conn = db.newConnection();

  await assert.rejects(runMigrations(conn, buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    assert.equal(err.connectionUnsafe, true);
    assert.equal(err.originalError, null);
    assert.match(err.message, /Migrations were applied/);
    assert.match(err.message, /Do not reuse this database connection/);
    return true;
  });

  assert.deepEqual([...db.applied.keys()], [1, 2], 'the committed migrations stay applied');
  assert.equal(db.lockOwner, conn.id, 'the lock is still held by this connection, so it must be destroyed');
});

test('unlock returning false is treated as unsafe, not as success', async () => {
  const db = new FakeDatabase();
  db.unlockMode = 'false';

  await assert.rejects(runMigrations(db.newConnection(), buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    assert.match(err.message, /Do not reuse this database connection/);
    return true;
  });
});

test('unlock failure after a migration failure keeps the original migration error and marks the connection unsafe', async () => {
  const db = new FakeDatabase();
  db.failOn = 'CREATE TABLE jobs';
  db.unlockMode = 'throw';

  await assert.rejects(runMigrations(db.newConnection(), buildMigrations(SAMPLE)), (err: unknown) => {
    assert.ok(err instanceof ConnectionUnsafeError);
    assert.equal(err.connectionUnsafe, true);
    assert.ok(err.originalError instanceof Error, 'the original migration error must be kept');
    assert.match((err.originalError as Error).message, /rolled back/);
    assert.match(err.message, /Migration failed: Migration 2 \(jobs\) failed and was rolled back/);
    assert.match(err.message, /Do not reuse this database connection/);
    return true;
  });

  assert.deepEqual([...db.applied.keys()], [1]);
});

test('runMigrationsWithPool destroys the connection when the lock query fails before acquisition', async () => {
  const db = new FakeDatabase();
  db.lockMode = 'throw';
  const { pool, connections } = poolOf(db);

  await assert.rejects(runMigrationsWithPool(pool, buildMigrations(SAMPLE)), ConnectionUnsafeError);

  assert.equal(connections[0].destroyed, true);
  assert.equal(db.lockOwner, null);
});

test('runMigrationsWithPool destroys a connection whose lock may be held after a lost reply, freeing the lock', async () => {
  const db = new FakeDatabase();
  db.lockMode = 'throw-after-acquire';
  const { pool, connections } = poolOf(db);

  await assert.rejects(runMigrationsWithPool(pool, buildMigrations(SAMPLE)), ConnectionUnsafeError);

  assert.equal(connections[0].released, true);
  assert.equal(connections[0].destroyed, true, 'a connection that may hold the lock must be destroyed');
  assert.equal(db.lockOwner, null, 'destroying the connection drops its session lock');
});

test('runMigrationsWithPool destroys the connection when unlock fails, so it is never reused', async () => {
  const db = new FakeDatabase();
  db.unlockMode = 'throw';
  const { pool, connections } = poolOf(db);

  await assert.rejects(runMigrationsWithPool(pool, buildMigrations(SAMPLE)), ConnectionUnsafeError);

  assert.equal(connections.length, 1);
  assert.equal(connections[0].released, true);
  assert.equal(connections[0].destroyed, true, 'a connection with an unreleased lock must be destroyed');
  assert.equal(db.lockOwner, null, 'destroying the connection drops its session lock');
});

test('runMigrationsWithPool destroys the connection after a migration failure', async () => {
  const db = new FakeDatabase();
  db.failOn = 'CREATE TABLE jobs';
  const { pool, connections } = poolOf(db);

  await assert.rejects(runMigrationsWithPool(pool, buildMigrations(SAMPLE)), /rolled back/);

  assert.equal(connections[0].destroyed, true);
  assert.equal(db.lockOwner, null);
});

test('runMigrationsWithPool returns a healthy connection to the pool after a successful run', async () => {
  const db = new FakeDatabase();
  const { pool, connections } = poolOf(db);

  const result = await runMigrationsWithPool(pool, buildMigrations(SAMPLE));

  assert.deepEqual(result.applied, [1, 2]);
  assert.equal(connections[0].released, true);
  assert.equal(connections[0].destroyed, false, 'a clean connection may be reused');
  assert.equal(db.lockOwner, null);
});

test('the real db/migrations folder loads and includes 001_init.sql', async () => {
  const migrations = await loadMigrationsFromDir(path.join(process.cwd(), 'db', 'migrations'));
  assert.equal(migrations[0].version, 1);
  assert.equal(migrations[0].name, 'init');
  assert.match(migrations[0].sql, /CREATE TABLE IF NOT EXISTS app_info/);
});
