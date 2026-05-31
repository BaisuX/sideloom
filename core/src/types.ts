export interface ClientInfo {
  id: string;
  name: string;
  role: "producer" | "display";
  token: string;
  pairedAt: string;
  lastOnlineAt?: string;
}

export interface StoreData {
  clients: ClientInfo[];
  pairingToken: string;
}

export interface WSMessage {
  type: string;
  payload: Record<string, unknown>;
}

export interface Config {
  port: number;
  host: string;
  dataDir: string;
}

export interface RateLimitEntry {
  count: number;
  resetTime: number;
}