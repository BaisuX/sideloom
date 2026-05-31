import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getConfig } from "./config";
import type { ClientInfo, StoreData } from "./types";
import { generatePairingToken } from "./pairing";

const STORE_FILE = "clients.json";

function storePath(): string {
  return join(getConfig().dataDir, STORE_FILE);
}

function defaultData(): StoreData {
  return {
    clients: [],
    pairingToken: generatePairingToken(),
  };
}

export function loadStore(): StoreData {
  const path = storePath();
  if (existsSync(path)) {
    try {
      return JSON.parse(readFileSync(path, "utf-8"));
    } catch (e) {
      console.error("[Core] Store: clients.json 文件损坏，使用新存储", e);
      // corrupted, return fresh
    }
  }
  const data = defaultData();
  saveStore(data);
  return data;
}

export function saveStore(data: StoreData): void {
  writeFileSync(storePath(), JSON.stringify(data, null, 2), "utf-8");
}

export function findClientByToken(data: StoreData, token: string): ClientInfo | undefined {
  return data.clients.find((c) => c.token === token);
}

export function findClientById(data: StoreData, id: string): ClientInfo | undefined {
  return data.clients.find((c) => c.id === id);
}

export function addClient(data: StoreData, client: ClientInfo): void {
  // 同 role+name 去重：保留新 client 但删除旧重复条目（用户重新配对时常见）
  data.clients = data.clients.filter(
    (c) => !(c.role === client.role && c.name === client.name)
  );
  data.clients.push(client);
  saveStore(data);
}

export function removeClient(data: StoreData, id: string): boolean {
  const idx = data.clients.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  data.clients.splice(idx, 1);
  saveStore(data);
  return true;
}

export function updateLastOnline(data: StoreData, id: string): void {
  const c = data.clients.find((x) => x.id === id);
  if (c) {
    c.lastOnlineAt = new Date().toISOString();
    saveStore(data);
  }
}

export function cleanupOfflineClients(
  data: StoreData,
  onlineIds: Set<string>,
  olderThanDays: number | null
): number {
  const before = data.clients.length;
  const cutoff = olderThanDays !== null ? Date.now() - olderThanDays * 86400_000 : null;

  data.clients = data.clients.filter((c) => {
    if (onlineIds.has(c.id)) return true; // 在线一律保留
    if (cutoff === null) return false; // 清理所有离线
    const ref = c.lastOnlineAt || c.pairedAt;
    return new Date(ref).getTime() > cutoff; // 较新的离线保留
  });

  const removed = before - data.clients.length;
  if (removed > 0) saveStore(data);
  return removed;
}
