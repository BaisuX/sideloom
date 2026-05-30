import { useState, useEffect, useRef, useCallback } from "react";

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
    };
    wsInstance.onclose = () => {
      wsInstance = null;
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      reconnectTimer = setTimeout(attempt, reconnectDelay);
      notify({ type: "disconnected" });
    };
    wsInstance.onerror = () => { /* close will fire */ };
    wsInstance.onmessage = (e) => {
      try { notify({ type: "message", data: JSON.parse(e.data) }); } catch (e) { console.error("[Display] WS: 消息 JSON 解析失败", e); }
    };
  }

  reconnectDelay = Math.min(reconnectDelay * 2, 30000);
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
  };
  wsInstance.onclose = () => {
    wsInstance = null;
    scheduleReconnect();
  };
  wsInstance.onerror = () => { /* close will fire */ };
  wsInstance.onmessage = (e) => {
    try { notify({ type: "message", data: JSON.parse(e.data) }); } catch (e) { console.error("[Display] WS: 消息 JSON 解析失败", e); }
  };
}

export function wsSend(obj: Record<string, unknown>) {
  if (wsInstance?.readyState === WebSocket.OPEN) {
    wsInstance.send(JSON.stringify(obj));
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