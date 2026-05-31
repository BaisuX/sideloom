import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { getConfig } from "./config";
import { loadStore, addClient, removeClient, saveStore, cleanupOfflineClients } from "./store";
import { validatePairingToken, regeneratePairingToken } from "./pairing";
import { attachWSServer, getOnlineStatus, getOnlineClientIds } from "./ws-hub";
import type { ClientInfo, StoreData, RateLimitEntry } from "./types";

const config = getConfig();
const store: StoreData = loadStore();

function json(res: ReturnType<typeof createServer> extends { on: any } ? any : any, status: number, body: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

function readBody(req: any): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk: string) => (data += chunk));
    req.on("end", () => resolve(data));
  });
}

function getLocalIPs(): string[] {
  const { networkInterfaces } = require("node:os");
  const nets = networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW = 60000;

function getClientIP(req: any): string {
  return req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count++;
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now > entry.resetTime) rateLimitMap.delete(ip);
  }
}, 60000);

const server = createServer(async (req, res) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  // GET /api/pairing-code
  if (req.method === "GET" && url.pathname === "/api/pairing-code") {
    json(res, 200, { code: store.pairingToken });
    return;
  }

  // POST /api/pairing-code/regenerate
  if (req.method === "POST" && url.pathname === "/api/pairing-code/regenerate") {
    const newCode = regeneratePairingToken();
    store.pairingToken = newCode;
    saveStore(store);
    console.log(`[Core] 配对码已刷新: ${newCode}`);
    json(res, 200, { code: newCode });
    return;
  }

  // GET /api/clients
  if (req.method === "GET" && url.pathname === "/api/clients") {
    const online = getOnlineStatus();
    const list = store.clients.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      online: online[c.id] ?? false,
      pairedAt: c.pairedAt,
      lastOnlineAt: c.lastOnlineAt,
    }));
    json(res, 200, { clients: list });
    return;
  }

  // POST /api/clients/cleanup  body: { olderThanDays?: number | null }
  // olderThanDays === null → 清理所有离线设备
  // olderThanDays === 数字 → 仅清理离线时间超过 N 天的设备
  if (req.method === "POST" && url.pathname === "/api/clients/cleanup") {
    const body = await readBody(req);
    let parsed: { olderThanDays?: number | null } = {};
    if (body) {
      try {
        parsed = JSON.parse(body);
      } catch (e) {
        console.error("[Core] HTTP: POST /api/clients/cleanup JSON 解析失败", e);
        json(res, 400, { error: "Invalid JSON" });
        return;
      }
    }
    const olderThanDays =
      typeof parsed.olderThanDays === "number" ? parsed.olderThanDays : null;
    const removed = cleanupOfflineClients(store, getOnlineClientIds(), olderThanDays);
    console.log(`[Core] 清理离线设备: ${removed} 个（olderThanDays=${olderThanDays}）`);
    json(res, 200, { removed });
    return;
  }

  // DELETE /api/clients/:id
  if (req.method === "DELETE" && url.pathname.startsWith("/api/clients/")) {
    const id = url.pathname.split("/").pop();
    if (!id) {
      json(res, 400, { error: "Client ID required" });
      return;
    }
    if (removeClient(store, id)) {
      console.log(`[Core] 设备已移除: ${id}`);
      json(res, 200, { removed: id });
    } else {
      json(res, 404, { error: "Client not found" });
    }
    return;
  }

  // POST /api/clients/pair
  if (req.method === "POST" && url.pathname === "/api/clients/pair") {
    const ip = getClientIP(req);
    if (!checkRateLimit(ip)) {
      res.writeHead(429, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Retry-After": "60" });
      res.end(JSON.stringify({ error: "Too many attempts, try again later" }));
      return;
    }
    const body = await readBody(req);
    let parsed: { pairingToken?: string; name?: string; role?: string };
    try {
      parsed = JSON.parse(body);
    } catch (e) {
      console.error("[Core] HTTP: POST /api/clients/pair JSON 解析失败", e);
      json(res, 400, { error: "Invalid JSON" });
      return;
    }

    if (!parsed.pairingToken || !parsed.name) {
      json(res, 400, { error: "pairingToken and name are required" });
      return;
    }

    if (!validatePairingToken(parsed.pairingToken, store.pairingToken)) {
      console.log(`[Core] 配对失败: IP=${ip}, 输入=${parsed.pairingToken}`);
      json(res, 403, { error: "Invalid pairing token" });
      return;
    }

    const role = parsed.role === "producer" ? "producer" : "display";

    const client: ClientInfo = {
      id: `cl_${randomUUID().slice(0, 8)}`,
      name: parsed.name,
      role,
      token: `sk_${randomUUID().replace(/-/g, "").slice(0, 32)}`,
      pairedAt: new Date().toISOString(),
    };

    addClient(store, client);

    const localIP = getLocalIPs()[0] || "localhost";
    json(res, 201, {
      clientId: client.id,
      name: client.name,
      role: client.role,
      token: client.token,
      wsUrl: `ws://${localIP}:${config.port}/ws`,
    });
    return;
  }

  // 404
  json(res, 404, { error: "Not found" });
});

attachWSServer(server, store);

// 30分钟自动刷新配对码
setInterval(() => {
  const newCode = regeneratePairingToken();
  store.pairingToken = newCode;
  saveStore(store);
  console.log(`[Core] 配对码已自动刷新: ${newCode}`);
}, 30 * 60 * 1000);

server.listen(config.port, config.host, () => {
  const ips = getLocalIPs();
  console.log("");
  console.log("  Sideloom Core v1.0.0");
  console.log("  ─────────────────────");
  console.log(`  HTTP  http://${config.host}:${config.port}`);
  console.log(`  WS    ws://${config.host}:${config.port}/ws`);
  for (const ip of ips) {
    console.log(`         ws://${ip}:${config.port}/ws`);
  }
  console.log(`  配对码  ${store.pairingToken}`);
  console.log("");
});
