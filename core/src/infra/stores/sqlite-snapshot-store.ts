import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { ISnapshotStore, Snapshot } from '../repository.js';

const MAX_SNAPSHOTS = 3;

export class SqliteSnapshotStore implements ISnapshotStore {
  constructor(private readonly db: Database.Database) {}

  save(displayId: string, kanbanId: string, content: string, sequence: number): Snapshot {
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO snapshots (id, display_id, kanban_id, content, sequence, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, displayId, kanbanId, content, sequence, now);

    this.prune(displayId, kanbanId);

    return { id, displayId, kanbanId, content, sequence, createdAt: now };
  }

  getLatest(displayId: string): Snapshot | undefined {
    const row = this.db
      .prepare(
        `SELECT s.* FROM snapshots s
       INNER JOIN (
         SELECT kanban_id, MAX(sequence) AS max_seq
         FROM snapshots WHERE display_id = ? GROUP BY kanban_id
       ) latest ON s.kanban_id = latest.kanban_id AND s.sequence = latest.max_seq
       WHERE s.display_id = ?
       ORDER BY s.sequence DESC LIMIT 1`,
      )
      .get(displayId, displayId) as SnapshotRow | undefined;
    return row ? toSnapshot(row) : undefined;
  }

  listByDisplayAndKanban(displayId: string, kanbanId: string): Snapshot[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM snapshots WHERE display_id = ? AND kanban_id = ? ORDER BY sequence ASC',
      )
      .all(displayId, kanbanId) as SnapshotRow[];
    return rows.map(toSnapshot);
  }

  deleteByDisplay(displayId: string): void {
    this.db.prepare('DELETE FROM snapshots WHERE display_id = ?').run(displayId);
  }

  clear(): void {
    this.db.exec('DELETE FROM snapshots');
  }

  private prune(displayId: string, kanbanId: string): void {
    this.db
      .prepare(
        `DELETE FROM snapshots WHERE id IN (
       SELECT id FROM snapshots WHERE display_id = ? AND kanban_id = ?
       ORDER BY sequence DESC LIMIT -1 OFFSET ?
     )`,
      )
      .run(displayId, kanbanId, MAX_SNAPSHOTS);
  }
}

interface SnapshotRow {
  id: string;
  display_id: string;
  kanban_id: string;
  content: string;
  sequence: number;
  created_at: string;
}

function toSnapshot(row: SnapshotRow): Snapshot {
  return {
    id: row.id,
    displayId: row.display_id,
    kanbanId: row.kanban_id,
    content: row.content,
    sequence: row.sequence,
    createdAt: row.created_at,
  };
}