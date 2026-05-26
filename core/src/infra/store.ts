import type { AppStores } from './repository.js';
import {
  MemoryClientStore,
  MemoryDeliveryStore,
  MemoryDisplayStore,
  MemoryKanbanStore,
  MemorySnapshotStore,
  MemorySubscriptionStore,
} from './stores/memory-stores.js';
import { getDatabase } from './database.js';
import { SqliteClientStore } from './stores/sqlite-client-store.js';
import { SqliteDisplayStore } from './stores/sqlite-display-store.js';
import { SqliteKanbanStore } from './stores/sqlite-kanban-store.js';
import { SqliteDeliveryStore } from './stores/sqlite-delivery-store.js';
import { SqliteSnapshotStore } from './stores/sqlite-snapshot-store.js';
import { SqliteSubscriptionStore } from './stores/sqlite-subscription-store.js';

let _store: AppStores | null = null;

export function createMemoryStores(): AppStores {
  return {
    clients: new MemoryClientStore(),
    displays: new MemoryDisplayStore(),
    kanbans: new MemoryKanbanStore(),
    deliveries: new MemoryDeliveryStore(),
    snapshots: new MemorySnapshotStore(),
    subscriptions: new MemorySubscriptionStore(),
  };
}

export function createSqliteStores(): AppStores {
  const db = getDatabase();
  return {
    clients: new SqliteClientStore(db),
    displays: new SqliteDisplayStore(db),
    kanbans: new SqliteKanbanStore(db),
    deliveries: new SqliteDeliveryStore(db),
    snapshots: new SqliteSnapshotStore(db),
    subscriptions: new SqliteSubscriptionStore(db),
  };
}

/** 单例 store，默认使用 SQLite */
export function getStore(): AppStores {
  if (!_store) {
    _store = createSqliteStores();
  }
  return _store;
}

/** 仅用于测试：注入内存 store */
export function setStore(stores: AppStores): void {
  _store = stores;
}

export const store = new Proxy({} as AppStores, {
  get(_target, prop) {
    return (getStore() as unknown as Record<string | symbol, unknown>)[prop];
  },
});