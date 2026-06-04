import { useEffect, useState } from "react";
import { getDebugStore } from "./store";
import { patchConsole, patchErrors, patchFetch } from "./patchers";

let initialized = false;

export function initDebug() {
  if (initialized) return;
  initialized = true;
  patchConsole();
  patchErrors();
  patchFetch();
  getDebugStore().bootCheckpoint("debug_init");
}

export function bootCheckpoint(stage: string) {
  getDebugStore().bootCheckpoint(stage);
}

if (typeof window !== "undefined") {
  initDebug();
}

export { getDebugStore };
export type { LogEntry, LogLevel, LogKind, LogMeta, DebugSnapshot } from "./store";

export function openDebugPanel() {
  getDebugStore().openPanel();
}
export function closeDebugPanel() {
  getDebugStore().closePanel();
}
export function toggleDebugPanel() {
  getDebugStore().togglePanel();
}

export function recordDebug(
  level: "log" | "info" | "warn" | "error",
  kind: "console" | "fetch" | "ws" | "error",
  text: string,
  meta?: Record<string, unknown>,
) {
  getDebugStore().record({ level, kind, text, meta });
}

export function useDebugStore() {
  const store = getDebugStore();
  const [snap, setSnap] = useState(() => store.snapshot());
  const [open, setOpen] = useState(() => store.isOpen());
  useEffect(() => {
    const unsub = store.subscribe(() => {
      setSnap(store.snapshot());
      setOpen(store.isOpen());
    });
    return unsub;
  }, [store]);
  return { ...snap, open };
}
