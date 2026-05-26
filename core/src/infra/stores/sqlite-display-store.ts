import type Database from 'better-sqlite3';
import type { Display, DisplayStatus } from '@sideloom/shared';
import type { IDisplayStore } from '../repository.js';

export class SqliteDisplayStore implements IDisplayStore {
  constructor(private readonly db: Database.Database) {}

  create(display: Display): void {
    this.db
      .prepare(
        `INSERT INTO displays (id, client_id, name, status, capabilities, current_kanban_id, last_seen_at, last_ack_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        display.id,
        display.clientId,
        display.name,
        display.status,
        JSON.stringify(display.capabilities),
        display.currentKanbanId ?? null,
        display.lastSeenAt,
        display.lastAckAt ?? null,
      );
  }

  getById(id: string): Display | undefined {
    const row = this.db.prepare('SELECT * FROM displays WHERE id = ?').get(id) as DisplayRow | undefined;
    return row ? toDisplay(row) : undefined;
  }

  findByClientId(clientId: string): Display | undefined {
    const row = this.db.prepare('SELECT * FROM displays WHERE client_id = ?').get(clientId) as DisplayRow | undefined;
    return row ? toDisplay(row) : undefined;
  }

  update(
    id: string,
    patch: Partial<Pick<Display, 'name' | 'status' | 'lastSeenAt' | 'lastAckAt' | 'currentKanbanId'>>,
  ): void {
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(patch)) {
      const col = camelToSnake(key);
      sets.push(`${col} = ?`);
      values.push(value ?? null);
    }
    if (sets.length === 0) return;
    values.push(id);
    this.db.prepare(`UPDATE displays SET ${sets.join(', ')} WHERE id = ?`).run(...values);
  }

  delete(id: string): boolean {
    const result = this.db.prepare('DELETE FROM displays WHERE id = ?').run(id);
    return result.changes > 0;
  }

  list(): Display[] {
    const rows = this.db.prepare('SELECT * FROM displays').all() as DisplayRow[];
    return rows.map(toDisplay);
  }

  /** 将所有 display 标记为 offline */
  markAllOffline(): void {
    this.db.prepare("UPDATE displays SET status = 'offline'").run();
  }

  clear(): void {
    this.db.exec('DELETE FROM displays');
  }
}

interface DisplayRow {
  id: string;
  client_id: string;
  name: string;
  status: string;
  capabilities: string;
  current_kanban_id: string | null;
  last_seen_at: string;
  last_ack_at: string | null;
}

function toDisplay(row: DisplayRow): Display {
  return {
    id: row.id,
    clientId: row.client_id,
    name: row.name,
    status: row.status as DisplayStatus,
    capabilities: JSON.parse(row.capabilities) as string[],
    currentKanbanId: row.current_kanban_id ?? undefined,
    lastSeenAt: row.last_seen_at,
    lastAckAt: row.last_ack_at ?? undefined,
  };
}

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}