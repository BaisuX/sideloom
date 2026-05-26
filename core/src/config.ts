import { networkInterfaces, homedir } from 'node:os';
import { join } from 'node:path';

function resolveLanHost(): string {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    const addrs = nets[name];
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        return addr.address;
      }
    }
  }
  return '127.0.0.1';
}

const host = process.env.SIDELOOM_HOST ?? '0.0.0.0';
const port = Number(process.env.SIDELOOM_PORT ?? 3000);
const publicHost = process.env.SIDELOOM_PUBLIC_HOST ?? resolveLanHost();

function resolveDbPath(): string {
  const env = process.env.SIDELOOM_DB_PATH;
  if (env) return env;
  return join(homedir(), '.sideloom', 'sideloom.db');
}

export const config = {
  host,
  port,
  publicHost,
  /** 开发环境默认配对码，生产应通过管理端动态签发 */
  devPairingToken: process.env.SIDELOOM_DEV_PAIRING_TOKEN ?? 'sideloom-dev-pair',
  wsHeartbeatMs: Number(process.env.SIDELOOM_WS_HEARTBEAT_MS ?? 30_000),
  apiPrefix: '/api',
  wsPath: '/ws',
  dbPath: resolveDbPath(),
} as const;

export function buildHttpBaseUrl(): string {
  const h = publicHost === '0.0.0.0' ? '127.0.0.1' : publicHost;
  return `http://${h}:${port}`;
}

export function buildWsUrl(token?: string): string {
  const h = publicHost === '0.0.0.0' ? '127.0.0.1' : publicHost;
  const base = `ws://${h}:${port}${config.wsPath}`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}
