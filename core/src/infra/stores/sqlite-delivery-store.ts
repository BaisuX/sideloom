import type Database from 'better-sqlite3';
import type { Delivery, DeliveryStatus } from '@sideloom/shared';
import type { IDeliveryStore } from '../repository.js';

export class SqliteDeliveryStore implements IDeliveryStore {
  constructor(private readonly db: Database.Database) {}

  create(delivery: Delivery): void {
    this.db
      .prepare(
        `INSERT INTO deliveries (id, kanban_id, display_id, client_id, kanban_version, content_snapshot, status, correlation_id, created_at, delivered_at, failed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        delivery.id,
        delivery.kanbanId,
        delivery.displayId,
        delivery.clientId ?? null,
        delivery.kanbanVersion,
        delivery.contentSnapshot,
        delivery.status,
        delivery.correlationId ?? null,
        delivery.createdAt,
        delivery.deliveredAt ?? null,
        delivery.failedAt ?? null,
      );
  }

  getById(id: string): Delivery | undefined {
    const row = this.db.prepare('SELECT * FROM deliveries WHERE id = ?').get(id) as DeliveryRow | undefined;
    return row ? toDelivery(row) : undefined;
  }

  update(id: string, delivery: Delivery): void {
    this.db
      .prepare(
        `UPDATE deliveries SET status = ?, delivered_at = ?, failed_at = ? WHERE id = ?`,
      )
      .run(
        delivery.status,
        delivery.deliveredAt ?? null,
        delivery.failedAt ?? null,
        id,
      );
  }

  listByDisplay(displayId: string): Delivery[] {
    const rows = this.db
      .prepare('SELECT * FROM deliveries WHERE display_id = ? ORDER BY created_at DESC')
      .all(displayId) as DeliveryRow[];
    return rows.map(toDelivery);
  }

  list(): Delivery[] {
    const rows = this.db
      .prepare('SELECT * FROM deliveries ORDER BY created_at DESC')
      .all() as DeliveryRow[];
    return rows.map(toDelivery);
  }

  deleteByDisplay(displayId: string): void {
    this.db.prepare('DELETE FROM deliveries WHERE display_id = ?').run(displayId);
  }

  clear(): void {
    this.db.exec('DELETE FROM deliveries');
  }
}

interface DeliveryRow {
  id: string;
  kanban_id: string;
  display_id: string;
  client_id: string | null;
  kanban_version: number;
  content_snapshot: string;
  status: string;
  correlation_id: string | null;
  created_at: string;
  delivered_at: string | null;
  failed_at: string | null;
}

function toDelivery(row: DeliveryRow): Delivery {
  return {
    id: row.id,
    kanbanId: row.kanban_id,
    displayId: row.display_id,
    clientId: row.client_id ?? undefined,
    kanbanVersion: row.kanban_version,
    contentSnapshot: row.content_snapshot,
    status: row.status as DeliveryStatus,
    correlationId: row.correlation_id ?? undefined,
    createdAt: row.created_at,
    deliveredAt: row.delivered_at ?? undefined,
    failedAt: row.failed_at ?? undefined,
  };
}