import type Database from 'better-sqlite3';
import type { Kanban, KanbanStatus, KanbanType } from '@sideloom/shared';
import type { IKanbanStore } from '../repository.js';

export class SqliteKanbanStore implements IKanbanStore {
  constructor(private readonly db: Database.Database) {}

  create(kanban: Kanban): void {
    this.db
      .prepare(
        `INSERT INTO kanbans (id, name, type, content, config, status, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        kanban.id,
        kanban.name,
        kanban.type,
        kanban.content,
        JSON.stringify(kanban.config),
        kanban.status,
        kanban.version,
        kanban.createdAt,
        kanban.updatedAt,
      );
  }

  getById(id: string): Kanban | undefined {
    const row = this.db.prepare('SELECT * FROM kanbans WHERE id = ?').get(id) as KanbanRow | undefined;
    return row ? toKanban(row) : undefined;
  }

  update(id: string, kanban: Kanban): void {
    this.db
      .prepare(
        `UPDATE kanbans SET name = ?, type = ?, content = ?, config = ?, status = ?, version = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        kanban.name,
        kanban.type,
        kanban.content,
        JSON.stringify(kanban.config),
        kanban.status,
        kanban.version,
        kanban.updatedAt,
        id,
      );
  }

  delete(id: string): boolean {
    const result = this.db.prepare('DELETE FROM kanbans WHERE id = ?').run(id);
    return result.changes > 0;
  }

  list(): Kanban[] {
    const rows = this.db.prepare('SELECT * FROM kanbans').all() as KanbanRow[];
    return rows.map(toKanban);
  }

  clear(): void {
    this.db.exec('DELETE FROM kanbans');
  }
}

interface KanbanRow {
  id: string;
  name: string;
  type: string;
  content: string;
  config: string;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
}

function toKanban(row: KanbanRow): Kanban {
  return {
    id: row.id,
    name: row.name,
    type: row.type as KanbanType,
    content: row.content,
    config: JSON.parse(row.config) as Record<string, unknown>,
    status: row.status as KanbanStatus,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}