import type Database from 'better-sqlite3';
import type { DisplaySubscription, SubscriptionMode } from '@sideloom/shared';
import type { ISubscriptionStore } from '../repository.js';

export class SqliteSubscriptionStore implements ISubscriptionStore {
  constructor(private readonly db: Database.Database) {}

  create(sub: DisplaySubscription): void {
    this.db
      .prepare(
        `INSERT INTO display_subscriptions (id, display_id, kanban_id, mode, priority, enabled, last_delivered_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        sub.id,
        sub.displayId,
        sub.kanbanId,
        sub.mode,
        sub.priority,
        sub.enabled ? 1 : 0,
        sub.lastDeliveredVersion ?? null,
        sub.createdAt,
        sub.updatedAt,
      );
  }

  getById(id: string): DisplaySubscription | undefined {
    const row = this.db
      .prepare('SELECT * FROM display_subscriptions WHERE id = ?')
      .get(id) as SubRow | undefined;
    return row ? toSub(row) : undefined;
  }

  update(id: string, sub: DisplaySubscription): void {
    this.db
      .prepare(
        `UPDATE display_subscriptions SET mode = ?, priority = ?, enabled = ?, last_delivered_version = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        sub.mode,
        sub.priority,
        sub.enabled ? 1 : 0,
        sub.lastDeliveredVersion ?? null,
        sub.updatedAt,
        id,
      );
  }

  delete(id: string): boolean {
    const result = this.db.prepare('DELETE FROM display_subscriptions WHERE id = ?').run(id);
    return result.changes > 0;
  }

  listByDisplay(displayId: string): DisplaySubscription[] {
    const rows = this.db
      .prepare('SELECT * FROM display_subscriptions WHERE display_id = ? ORDER BY priority DESC')
      .all(displayId) as SubRow[];
    return rows.map(toSub);
  }

  listByKanban(kanbanId: string): DisplaySubscription[] {
    const rows = this.db
      .prepare('SELECT * FROM display_subscriptions WHERE kanban_id = ? ORDER BY priority DESC')
      .all(kanbanId) as SubRow[];
    return rows.map(toSub);
  }

  findByDisplayAndKanban(displayId: string, kanbanId: string): DisplaySubscription | undefined {
    const row = this.db
      .prepare('SELECT * FROM display_subscriptions WHERE display_id = ? AND kanban_id = ?')
      .get(displayId, kanbanId) as SubRow | undefined;
    return row ? toSub(row) : undefined;
  }

  list(): DisplaySubscription[] {
    const rows = this.db.prepare('SELECT * FROM display_subscriptions').all() as SubRow[];
    return rows.map(toSub);
  }

  clear(): void {
    this.db.exec('DELETE FROM display_subscriptions');
  }
}

interface SubRow {
  id: string;
  display_id: string;
  kanban_id: string;
  mode: string;
  priority: number;
  enabled: number;
  last_delivered_version: number | null;
  created_at: string;
  updated_at: string;
}

function toSub(row: SubRow): DisplaySubscription {
  return {
    id: row.id,
    displayId: row.display_id,
    kanbanId: row.kanban_id,
    mode: row.mode as SubscriptionMode,
    priority: row.priority,
    enabled: row.enabled === 1,
    lastDeliveredVersion: row.last_delivered_version ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
