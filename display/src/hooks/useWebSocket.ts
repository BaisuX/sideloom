import { useState, useEffect, useRef, useCallback } from "react";

type WsEvent =
  | { type: "connected" }
  | { type: "disconnected" }
  | { type: "message"; data: Record<string, unknown> }
  | { type: "error" };

let wsInstance: WebSocket | null = null;
const listeners = new Set<(e: WsEvent) => void>();

function notify(e: WsEvent) {
  listeners.forEach((fn) => fn(e));
}

export function wsConnect(url: string) {
  wsClose();
  try {
    wsInstance = new WebSocket(url);
  } catch (e) {
    console.error("[Display] WS: 连接失败", e);
    notify({ type: "error" });
    return;
  }
  wsInstance.onopen = () => notify({ type: "connected" });
  wsInstance.onclose = () => notify({ type: "disconnected" });
  wsInstance.onerror = () => notify({ type: "error" });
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
  if (wsInstance) {
    wsInstance.close();
    wsInstance = null;
  }
}

export function useWebSocket(url: string | null) {
  const [connected, setConnected] = useState(false);
  const readyRef = useRef(false);

  useEffect(() => {
    if (!url) {
      setConnected(false);
      return;
    }

    const handler = (e: WsEvent) => {
      if (e.type === "connected") {
        setConnected(true);
        readyRef.current = true;
      } else if (e.type === "disconnected") {
        setConnected(false);
        readyRef.current = false;
      }
    };

    listeners.add(handler);
    wsConnect(url);

    return () => void (listeners.delete(handler));
  }, [url]);

  const onMessage = useCallback((fn: (data: Record<string, unknown>) => void) => {
    const handler = (e: WsEvent) => {
      if (e.type === "message") fn(e.data);
    };
    listeners.add(handler);
    return () => void (listeners.delete(handler));
  }, []);

  return { connected, readyRef, onMessage };
}