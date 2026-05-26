import type { Delivery, Display, Kanban, SideloomClient } from '@sideloom/shared';

/** MVP 内存存储，阶段 5 替换为 SQLite Repository */
export class MemoryStore {
  readonly clients = new Map<string, SideloomClient>();
  readonly displays = new Map<string, Display>();
  readonly kanbans = new Map<string, Kanban>();
  readonly deliveries = new Map<string, Delivery>();
  /** token -> clientId */
  readonly tokens = new Map<string, string>();
  /** displayId -> 最新快照内容 */
  readonly snapshots = new Map<string, { kanbanId: string; content: string; sequence: number }>();
}

export const store = new MemoryStore();
