import Database from 'better-sqlite3';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { logger } from './logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

let _db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (_db) return _db;

  const dbPath = config.dbPath;
  const dbDir = dirname(dbPath);
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }

  _db = new Database(dbPath);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');

  runMigrations(_db);
  logger.info('db.connected', { path: dbPath });

  return _db;
}

function runMigrations(db: Database.Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);

  const migrationsDir = join(__dirname, 'migrations');
  const files = ['001_init.sql'];

  for (const file of files) {
    const row = db.prepare('SELECT name FROM _migrations WHERE name = ?').get(file) as { name: string } | undefined;
    if (row) continue;

    const sql = readFileSync(join(migrationsDir, file), 'utf-8');
    db.exec(sql);
    db.prepare('INSERT INTO _migrations (name, applied_at) VALUES (?, ?)').run(file, new Date().toISOString());
    logger.info('db.migration', { file });
  }

  ensureDisplaySubscriptionTimestampColumns(db);
}

function ensureDisplaySubscriptionTimestampColumns(db: Database.Database): void {
  const columns = db.prepare('PRAGMA table_info(display_subscriptions)').all() as Array<{ name: string }>;
  const names = new Set(columns.map((column) => column.name));

  if (!names.has('created_at')) {
    db.exec("ALTER TABLE display_subscriptions ADD COLUMN created_at TEXT");
  }

  if (!names.has('updated_at')) {
    db.exec("ALTER TABLE display_subscriptions ADD COLUMN updated_at TEXT");
  }

  db.exec(`
    UPDATE display_subscriptions
    SET
      created_at = COALESCE(created_at, datetime('now')),
      updated_at = COALESCE(updated_at, created_at, datetime('now'))
  `);
}

export function closeDatabase(): void {
  if (_db) {
    _db.close();
    _db = null;
    logger.info('db.closed');
  }
}

/** 仅用于测试：使用内存数据库 */
export function createTestDatabase(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const migrationsDir = join(__dirname, 'migrations');
  const sql = readFileSync(join(migrationsDir, '001_init.sql'), 'utf-8');
  db.exec(sql);
  return db;
}
