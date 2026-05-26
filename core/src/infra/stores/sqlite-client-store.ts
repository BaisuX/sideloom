import type Database from 'better-sqlite3';
import type { ClientStatus, SideloomClient } from '@sideloom/shared';
import type { IClientStore } from '../repository.js';

export class SqliteClientStore implements IClientStore {
  constructor(private readonly db: Database.Database) {}

  create(client: SideloomClient): void {
    this.db
      .prepare(
        `INSERT INTO clients (id, name, kind, role, capabilities, token, status, last_seen_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        client.id,
        client.name,
        client.kind,
        client.role,
        JSON.stringify(client.capabilities),
        client.token,
        client.status,
        client.lastSeenAt,
        client.createdAt,
      );
  }

  getById(id: string): SideloomClient | undefined {
    const row = this.db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as ClientRow | undefined;
    return row ? toClient(row) : undefined;
  }

  getByToken(token: string): SideloomClient | undefined {
    const row = this.db.prepare('SELECT * FROM clients WHERE token = ?').get(token) as ClientRow | undefined;
    return row ? toClient(row) : undefined;
  }

  updateStatus(id: string, status: ClientStatus): void {
    this.db
      .prepare('UPDATE clients SET status = ?, last_seen_at = ? WHERE id = ?')
      .run(status, new Date().toISOString(), id);
  }

  update(id: string, patch: Partial<Pick<SideloomClient, 'name' | 'status'>>): void {
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(patch)) {
      const col = camelToSnake(key);
      sets.push(`${col} = ?`);
      values.push(value ?? null);
    }
    if (sets.length === 0) return;
    sets.push('last_seen_at = ?');
    values.push(new Date().toISOString());
    values.push(id);
    this.db.prepare(`UPDATE clients SET ${sets.join(', ')} WHERE id = ?`).run(...values);
  }

  delete(id: string): boolean {
    const result = this.db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    return result.changes > 0;
  }

  list(): SideloomClient[] {
    const rows = this.db.prepare('SELECT * FROM clients').all() as ClientRow[];
    return rows.map(toClient);
  }

  clear(): void {
    this.db.exec('DELETE FROM clients');
  }
}

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

interface ClientRow {
  id: string;
  name: string;
  kind: string;
  role: string;
  capabilities: string;
  token: string;
  status: string;
  last_seen_at: string;
  created_at: string;
}

function toClient(row: ClientRow): SideloomClient {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as SideloomClient['kind'],
    role: row.role as SideloomClient['role'],
    capabilities: JSON.parse(row.capabilities) as string[],
    token: row.token,
    status: row.status as ClientStatus,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
  };
}