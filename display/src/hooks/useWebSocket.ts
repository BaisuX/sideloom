import { useState, useEffect, useRef, useCallback } from "react";
import { getDebugStore } from "../utils/debug";

type WsEvent =
  | { type: "connected" }
  | { type: "disconnected" }
  | { type: "message"; data: Record<string, unknown> }
  | { type: "error" };

let wsInstance: WebSocket | null = null;
const listeners = new Set<(e: WsEvent) => void>();

let reconnectDelay = 1000;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectUrl: string | null = null;
let disconnectTime = 0;

function notify(e: WsEvent) {
  listeners.forEach((fn) => fn(e));
}

function shortPayload(data: unknown): string {
  try {
    return JSON.stringify(data).slice(0, 200);
  } catch {
    return String(data).slice(0, 200);
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  if (!reconnectUrl) return;
  disconnectTime = Date.now();
  notify({ type: "disconnected" });

  function attempt() {
    if (!reconnectUrl) return;
    try {
      wsInstance = new WebSocket(reconnectUrl);
    } catch (e) {
      console.error("[Display] WS: 重连失败", e);
    }
    if (!wsInstance) {
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      reconnectTimer = setTimeout(attempt, reconnectDelay);
      return;
    }
    wsInstance.onopen = () => {
      reconnectDelay = 1000;
      disconnectTime = 0;
      reconnectTimer = null;
      notify({ type: "connected" });
      getDebugStore().recordWs({ wsType: "open", direction: "in" });
    };
    wsInstance.onclose = (e) => {
      wsInstance = null;
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      reconnectTimer = setTimeout(attempt, reconnectDelay);
      notify({ type: "disconnected" });
      getDebugStore().recordWs({
        wsType: "close",
        direction: "in",
        wsPayload: `code=${e.code} reason=${e.reason || "(none)"}`,
      });
    };
    wsInstance.onerror = () => {
      getDebugStore().recordWs({ wsType: "error", direction: "in" });
    };
    wsInstance.onmessage = (e) => {
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(e.data);
      } catch (err) {
        console.error("[Display] WS: 消息 JSON 解析失败", err);
        return;
      }
      if (!parsed || typeof parsed !== "object") return;
      notify({ type: "message", data: parsed });
      const t = typeof parsed.type === "string" ? parsed.type : "unknown";
      getDebugStore().recordWs({
        wsType: t,
        direction: "in",
        wsPayload: shortPayload(parsed),
      });
    };
  }

  reconnectTimer = setTimeout(attempt, reconnectDelay);
}

export function wsConnect(url: string) {
  wsClose();
  reconnectUrl = url;
  disconnectTime = 0;
  try {
    wsInstance = new WebSocket(url);
  } catch (e) {
    console.error("[Display] WS: 连接失败", e);
    notify({ type: "error" });
    scheduleReconnect();
    return;
  }
  wsInstance.onopen = () => {
    reconnectDelay = 1000;
    disconnectTime = 0;
    notify({ type: "connected" });
    getDebugStore().recordWs({ wsType: "open", direction: "in" });
  };
  wsInstance.onclose = (e) => {
    wsInstance = null;
    scheduleReconnect();
    getDebugStore().recordWs({
      wsType: "close",
      direction: "in",
      wsPayload: `code=${e.code} reason=${e.reason || "(none)"}`,
    });
  };
  wsInstance.onerror = () => {
    getDebugStore().recordWs({ wsType: "error", direction: "in" });
  };
  wsInstance.onmessage = (e) => {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(e.data);
    } catch (err) {
      console.error("[Display] WS: 消息 JSON 解析失败", err);
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    notify({ type: "message", data: parsed });
    const t = typeof parsed.type === "string" ? parsed.type : "unknown";
    getDebugStore().recordWs({
      wsType: t,
      direction: "in",
      wsPayload: shortPayload(parsed),
    });
  };
}

export function wsSend(obj: Record<string, unknown>) {
  if (wsInstance?.readyState === WebSocket.OPEN) {
    wsInstance.send(JSON.stringify(obj));
    getDebugStore().recordWs({
      wsType: typeof obj.type === "string" ? obj.type : "unknown",
      direction: "out",
      wsPayload: shortPayload(obj),
    });
  }
}

export function wsClose() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectUrl = null;
  disconnectTime = 0;
  if (wsInstance) {
    wsInstance.close();
    wsInstance = null;
  }
}

export function useWebSocket(url: string | null) {
  const [connected, setConnected] = useState(false);
  const [retryIn, setRetryIn] = useState<number | null>(null);
  const [isStale, setIsStale] = useState(false);
  const readyRef = useRef(false);
  const retryIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!url) {
      setConnected(false);
      setRetryIn(null);
      setIsStale(false);
      if (retryIntervalRef.current) {
        clearInterval(retryIntervalRef.current);
        retryIntervalRef.current = null;
      }
      return;
    }

    const handler = (e: WsEvent) => {
      if (e.type === "connected") {
        setConnected(true);
        setRetryIn(null);
        setIsStale(false);
        readyRef.current = true;
        if (retryIntervalRef.current) {
          clearInterval(retryIntervalRef.current);
          retryIntervalRef.current = null;
        }
      } else if (e.type === "disconnected") {
        setConnected(false);
        readyRef.current = false;
      }
    };

    listeners.add(handler);
    wsConnect(url);

    retryIntervalRef.current = setInterval(() => {
      if (disconnectTime > 0) {
        const elapsed = Math.floor((Date.now() - disconnectTime) / 1000);
        if (elapsed > 30) setIsStale(true);
        if (reconnectTimer) {
          const remaining = Math.ceil(reconnectDelay / 1000 - (elapsed % Math.ceil(reconnectDelay / 1000)));
          setRetryIn(Math.max(0, remaining));
        }
      }
    }, 1000);

    return () => {
      listeners.delete(handler);
      if (retryIntervalRef.current) {
        clearInterval(retryIntervalRef.current);
        retryIntervalRef.current = null;
      }
      wsClose();
    };
  }, [url]);

  const onMessage = useCallback((fn: (data: Record<string, unknown>) => void) => {
    const handler = (e: WsEvent) => {
      if (e.type === "message") fn(e.data);
    };
    listeners.add(handler);
    return () => void (listeners.delete(handler));
  }, []);

  return { connected, readyRef, onMessage, retryIn, isStale };
}
