import { randomUUID } from 'node:crypto';
import type {
  ClientStatus,
  Delivery,
  Display,
  DisplaySubscription,
  Kanban,
  SideloomClient,
} from '@sideloom/shared';
import type {
  IClientStore,
  IDeliveryStore,
  IDisplayStore,
  IKanbanStore,
  ISnapshotStore,
  ISubscriptionStore,
  Snapshot,
} from '../repository.js';

/* ===== Memory Client Store ===== */
export class MemoryClientStore implements IClientStore {
  private readonly clients = new Map<string, SideloomClient>();
  private readonly tokens = new Map<string, string>();

  create(client: SideloomClient): void {
    this.clients.set(client.id, client);
    this.tokens.set(client.token, client.id);
  }

  getById(id: string): SideloomClient | undefined {
    return this.clients.get(id);
  }

  getByToken(token: string): SideloomClient | undefined {
    const id = this.tokens.get(token);
    return id ? this.clients.get(id) : undefined;
  }

  updateStatus(id: string, status: ClientStatus): void {
    const client = this.clients.get(id);
    if (client) {
      client.status = status;
      client.lastSeenAt = new Date().toISOString();
    }
  }

  update(id: string, patch: Partial<Pick<SideloomClient, 'name' | 'status'>>): void {
    const client = this.clients.get(id);
    if (client) {
      Object.assign(client, patch);
      client.lastSeenAt = new Date().toISOString();
    }
  }

  delete(id: string): boolean {
    const client = this.clients.get(id);
    if (!client) return false;
    this.tokens.delete(client.token);
    return this.clients.delete(id);
  }

  list(): SideloomClient[] {
    return [...this.clients.values()];
  }

  /** 内部访问 — 仅供测试清理使用 */
  _maps() {
    return { clients: this.clients, tokens: this.tokens };
  }

  clear(): void {
    this.clients.clear();
    this.tokens.clear();
  }
}

/* ===== Memory Display Store ===== */
export class MemoryDisplayStore implements IDisplayStore {
  private readonly displays = new Map<string, Display>();

  create(display: Display): void {
    this.displays.set(display.id, display);
  }

  getById(id: string): Display | undefined {
    return this.displays.get(id);
  }

  findByClientId(clientId: string): Display | undefined {
    for (const d of this.displays.values()) {
      if (d.clientId === clientId) return d;
    }
    return undefined;
  }

  update(id: string, patch: Partial<Pick<Display, 'name' | 'status' | 'lastSeenAt' | 'lastAckAt' | 'currentKanbanId'>>): void {
    const display = this.displays.get(id);
    if (!display) return;
    Object.assign(display, patch);
  }

  delete(id: string): boolean {
    return this.displays.delete(id);
  }

  list(): Display[] {
    return [...this.displays.values()];
  }

  _map() {
    return this.displays;
  }

  clear(): void {
    this.displays.clear();
  }
}

/* ===== Memory Kanban Store ===== */
export class MemoryKanbanStore implements IKanbanStore {
  private readonly kanbans = new Map<string, Kanban>();

  create(kanban: Kanban): void {
    this.kanbans.set(kanban.id, kanban);
  }

  getById(id: string): Kanban | undefined {
    return this.kanbans.get(id);
  }

  update(id: string, kanban: Kanban): void {
    this.kanbans.set(id, kanban);
  }

  delete(id: string): boolean {
    return this.kanbans.delete(id);
  }

  list(): Kanban[] {
    return [...this.kanbans.values()];
  }

  _map() {
    return this.kanbans;
  }

  clear(): void {
    this.kanbans.clear();
  }
}

/* ===== Memory Delivery Store ===== */
export class MemoryDeliveryStore implements IDeliveryStore {
  private readonly deliveries = new Map<string, Delivery>();

  create(delivery: Delivery): void {
    this.deliveries.set(delivery.id, delivery);
  }

  getById(id: string): Delivery | undefined {
    return this.deliveries.get(id);
  }

  update(id: string, delivery: Delivery): void {
    this.deliveries.set(id, delivery);
  }

  listByDisplay(displayId: string): Delivery[] {
    return [...this.deliveries.values()].filter((d) => d.displayId === displayId);
  }

  deleteByDisplay(displayId: string): void {
    for (const [id, d] of this.deliveries.entries()) {
      if (d.displayId === displayId) {
        this.deliveries.delete(id);
      }
    }
  }

  list(): Delivery[] {
    return [...this.deliveries.values()];
  }

  _map() {
    return this.deliveries;
  }

  clear(): void {
    this.deliveries.clear();
  }
}

/* ===== Memory Snapshot Store ===== */
export class MemorySnapshotStore implements ISnapshotStore {
  private readonly snapshots = new Map<string, Snapshot[]>();

  save(displayId: string, kanbanId: string, content: string, sequence: number): Snapshot {
    const key = `${displayId}:${kanbanId}`;
    const snap: Snapshot = {
      id: randomUUID(),
      displayId,
      kanbanId,
      content,
      sequence,
      createdAt: new Date().toISOString(),
    };
    const list = this.snapshots.get(key) ?? [];
    list.push(snap);
    while (list.length > 3) list.shift();
    this.snapshots.set(key, list);
    return snap;
  }

  getLatest(displayId: string): Snapshot | undefined {
    let latest: Snapshot | undefined;
    for (const [key, list] of this.snapshots) {
      if (key.startsWith(displayId + ':')) {
        const last = list.at(-1);
        if (last && (!latest || last.sequence > latest.sequence)) {
          latest = last;
        }
      }
    }
    return latest;
  }

  listByDisplayAndKanban(displayId: string, kanbanId: string): Snapshot[] {
    return this.snapshots.get(`${displayId}:${kanbanId}`) ?? [];
  }

  deleteByDisplay(displayId: string): void {
    for (const key of this.snapshots.keys()) {
      if (key.startsWith(displayId + ':')) {
        this.snapshots.delete(key);
      }
    }
  }

  _map() {
    return this.snapshots;
  }

  clear(): void {
    this.snapshots.clear();
  }
}

/* ===== Memory Subscription Store ===== */
export class MemorySubscriptionStore implements ISubscriptionStore {
  private readonly subs = new Map<string, DisplaySubscription>();

  create(sub: DisplaySubscription): void {
    this.subs.set(sub.id, sub);
  }

  getById(id: string): DisplaySubscription | undefined {
    return this.subs.get(id);
  }

  update(id: string, sub: DisplaySubscription): void {
    this.subs.set(id, sub);
  }

  delete(id: string): boolean {
    return this.subs.delete(id);
  }

  listByDisplay(displayId: string): DisplaySubscription[] {
    return [...this.subs.values()].filter((s) => s.displayId === displayId);
  }

  listByKanban(kanbanId: string): DisplaySubscription[] {
    return [...this.subs.values()].filter((s) => s.kanbanId === kanbanId);
  }

  findByDisplayAndKanban(displayId: string, kanbanId: string): DisplaySubscription | undefined {
    for (const s of this.subs.values()) {
      if (s.displayId === displayId && s.kanbanId === kanbanId) return s;
    }
    return undefined;
  }

  list(): DisplaySubscription[] {
    return [...this.subs.values()];
  }

  _map() {
    return this.subs;
  }

  clear(): void {
    this.subs.clear();
  }
}