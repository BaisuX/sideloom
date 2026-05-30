import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { getConfig } from "./config";
import { loadStore, addClient } from "./store";
import { validatePairingToken } from "./pairing";
import { attachWSServer, getOnlineStatus } from "./ws-hub";
import type { ClientInfo, StoreData } from "./types";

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

  // GET /api/clients
  if (req.method === "GET" && url.pathname === "/api/clients") {
    const online = getOnlineStatus();
    const list = store.clients.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      online: online[c.id] ?? false,
      pairedAt: c.pairedAt,
    }));
    json(res, 200, { clients: list });
    return;
  }

  // POST /api/clients/pair
  if (req.method === "POST" && url.pathname === "/api/clients/pair") {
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
