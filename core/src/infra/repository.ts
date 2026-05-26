import type {
  ClientStatus,
  Delivery,
  Display,
  DisplaySubscription,
  Kanban,
  SideloomClient,
} from '@sideloom/shared';

/** 快照记录 */
export interface Snapshot {
  id: string;
  displayId: string;
  kanbanId: string;
  content: string;
  sequence: number;
  createdAt: string;
}

export interface IClientStore {
  create(client: SideloomClient): void;
  getById(id: string): SideloomClient | undefined;
  getByToken(token: string): SideloomClient | undefined;
  updateStatus(id: string, status: ClientStatus): void;
  update(id: string, patch: Partial<Pick<SideloomClient, 'name' | 'status'>>): void;
  delete(id: string): boolean;
  list(): SideloomClient[];
  clear(): void;
}

export interface IDisplayStore {
  create(display: Display): void;
  getById(id: string): Display | undefined;
  findByClientId(clientId: string): Display | undefined;
  update(id: string, patch: Partial<Pick<Display, 'name' | 'status' | 'lastSeenAt' | 'lastAckAt' | 'currentKanbanId'>>): void;
  delete(id: string): boolean;
  list(): Display[];
  clear(): void;
}

export interface IKanbanStore {
  create(kanban: Kanban): void;
  getById(id: string): Kanban | undefined;
  update(id: string, kanban: Kanban): void;
  delete(id: string): boolean;
  list(): Kanban[];
  clear(): void;
}

export interface IDeliveryStore {
  create(delivery: Delivery): void;
  getById(id: string): Delivery | undefined;
  update(id: string, delivery: Delivery): void;
  listByDisplay(displayId: string): Delivery[];
  deleteByDisplay(displayId: string): void;
  list(): Delivery[];
  clear(): void;
}

export interface ISnapshotStore {
  save(displayId: string, kanbanId: string, content: string, sequence: number): Snapshot;
  getLatest(displayId: string): Snapshot | undefined;
  listByDisplayAndKanban(displayId: string, kanbanId: string): Snapshot[];
  deleteByDisplay(displayId: string): void;
  clear(): void;
}

export interface ISubscriptionStore {
  create(sub: DisplaySubscription): void;
  getById(id: string): DisplaySubscription | undefined;
  update(id: string, sub: DisplaySubscription): void;
  delete(id: string): boolean;
  listByDisplay(displayId: string): DisplaySubscription[];
  listByKanban(kanbanId: string): DisplaySubscription[];
  findByDisplayAndKanban(displayId: string, kanbanId: string): DisplaySubscription | undefined;
  list(): DisplaySubscription[];
  clear(): void;
}

/** 组合所有存储接口 */
export interface AppStores {
  clients: IClientStore;
  displays: IDisplayStore;
  kanbans: IKanbanStore;
  deliveries: IDeliveryStore;
  snapshots: ISnapshotStore;
  subscriptions: ISubscriptionStore;
}