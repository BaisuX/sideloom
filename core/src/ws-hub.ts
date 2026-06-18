import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "node:http";
import type { Server } from "node:http";
import type { ClientInfo, StoreData, WSMessage } from "./types";
import { findClientByToken, findClientById, updateLastOnline } from "./store";

interface ConnectedClient {
  client: ClientInfo;
  ws: WebSocket;
}

const producers = new Map<string, ConnectedClient>();
const displays = new Map<string, ConnectedClient>();

let store: StoreData;

function log(msg: string) {
  const ts = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  console.log(`[${ts}] ${msg}`);
}

export function attachWSServer(server: Server, storeRef: StoreData) {
  store = storeRef;

  const wss = new WebSocketServer({ server });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const client = authenticate(req);
    if (!client) {
      ws.close(4001, "Unauthorized");
      return;
    }

    const conn: ConnectedClient = { client, ws };

    if (client.role === "producer") {
      producers.set(client.id, conn);
    } else {
      displays.set(client.id, conn);
    }

    log(`${client.role} 上线: ${client.name} (${client.id})`);

    broadcastToProducers({
      type: "device:online",
      payload: { clientId: client.id, name: client.name, role: client.role },
    });

    ws.on("message", (raw) => {
      let msg: WSMessage;
      try {
        msg = JSON.parse(raw.toString());
      } catch (e) {
        console.error("[Core] WS: 消息 JSON 解析失败", e);
        return;
      }

      handleMessage(client, msg);
    });

    ws.on("close", () => {
      if (client.role === "producer") {
        producers.delete(client.id);
      } else {
        displays.delete(client.id);
      }

      updateLastOnline(store, client.id);

      log(`${client.role} 离线: ${client.name} (${client.id})`);

      broadcastToProducers({
        type: "device:offline",
        payload: { clientId: client.id, name: client.name, role: client.role },
      });
    });

    ws.on("error", (err) => {
      console.error("[Core] WS: 连接错误", err.message);
    });
  });

  return wss;
}

function authenticate(req: IncomingMessage): ClientInfo | null {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);
  const token = url.searchParams.get("token");
  if (!token) return null;
  return findClientByToken(store, token) || null;
}

function handleMessage(client: ClientInfo, msg: WSMessage) {
  switch (msg.type) {
    case "kanban:sync": {
      const targetId = msg.payload.targetDisplayId as string | undefined;

      if (targetId) {
        sendToDisplay(targetId, {
          type: "kanban:update",
          payload: {
            name: msg.payload.name,
            content: msg.payload.content,
          },
        });
      } else {
        broadcastToDisplays({
          type: "kanban:update",
          payload: {
            name: msg.payload.name,
            content: msg.payload.content,
          },
        });
      }
      break;
    }

    case "kanban:ack": {
      broadcastToProducers({
        type: "sync:status",
        payload: {
          status: "delivered",
          displayId: client.id,
          displayName: client.name,
        },
      });
      break;
    }

    case "theme:update": {
      broadcastToDisplays({
        type: "theme:update",
        payload: msg.payload,
      });
      break;
    }

    case "note:sync": {
      const targetId = msg.payload.targetDisplayId as string | undefined;
      const noteMsg: WSMessage = {
        type: "note:update",
        payload: {
          path: msg.payload.path,
          title: msg.payload.title,
          content: msg.payload.content,
        },
      };

      if (targetId) {
        sendToDisplay(targetId, noteMsg);
      } else {
        broadcastToDisplays(noteMsg);
      }
      break;
    }

    case "note:error": {
      const targetId = msg.payload.targetDisplayId as string | undefined;
      const errorMsg: WSMessage = {
        type: "note:error",
        payload: {
          path: msg.payload.path,
          message: msg.payload.message,
        },
      };

      if (targetId) {
        sendToDisplay(targetId, errorMsg);
      } else {
        broadcastToDisplays(errorMsg);
      }
      break;
    }

    case "note:request": {
      broadcastToProducers({
        type: "note:request",
        payload: {
          path: msg.payload.path,
          targetDisplayId: client.id,
        },
      });
      break;
    }

    case "kanban:task-update": {
      broadcastToProducers({
        type: "kanban:task-update",
        payload: msg.payload,
      });
      break;
    }

    default:
      // unknown message type, ignore
      break;
  }
}

function sendToDisplay(displayId: string, msg: WSMessage) {
  const conn = displays.get(displayId);
  if (!conn || conn.ws.readyState !== WebSocket.OPEN) {
    broadcastToProducers({
      type: "sync:status",
      payload: {
        status: "failed",
        displayId,
        reason: "device_offline",
      },
    });
    return;
  }
  conn.ws.send(JSON.stringify(msg));
  log(`kanban:update → ${conn.client.name}`);
}

function broadcastToDisplays(msg: WSMessage) {
  let sent = 0;
  for (const conn of displays.values()) {
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(JSON.stringify(msg));
      sent++;
    }
  }
  log(`kanban:update → ${sent} 个 display`);
  if (sent === 0) {
    broadcastToProducers({
      type: "sync:status",
      payload: { status: "failed", reason: "no_displays_online" },
    });
  }
}

function broadcastToProducers(msg: WSMessage) {
  for (const conn of producers.values()) {
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(JSON.stringify(msg));
    }
  }
}

export function getOnlineStatus() {
  const result: Record<string, boolean> = {};
  for (const c of store.clients) {
    if (c.role === "display") {
      result[c.id] = displays.has(c.id);
    } else {
      result[c.id] = producers.has(c.id);
    }
  }
  return result;
}

export function getOnlineClientIds(): Set<string> {
  const ids = new Set<string>();
  for (const id of producers.keys()) ids.add(id);
  for (const id of displays.keys()) ids.add(id);
  return ids;
}
