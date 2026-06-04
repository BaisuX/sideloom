export type LogLevel = "log" | "info" | "warn" | "error";
export type LogKind = "console" | "fetch" | "ws" | "error";

export interface LogMeta {
  url?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  responsePreview?: string;
  wsType?: string;
  direction?: "in" | "out";
  wsPayload?: string;
  stack?: string;
  source?: string;
}

export interface LogEntry {
  id: number;
  ts: number;
  level: LogLevel;
  kind: LogKind;
  text: string;
  meta?: LogMeta;
}

export interface DebugSnapshot {
  main: LogEntry[];
  errors: LogEntry[];
}

const MAX_MAIN = 200;
const MAX_ERROR = 50;
const TEXT_MAX = 500;
const STACK_MAX = 1000;
const META_MAX = 200;
const PERSIST_KEY = "__sideloom_debug__";
const PERSIST_MAX_ENTRIES = 100;

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + "…" : s;
}

function stringifyArgs(args: unknown[]): string {
  const out = args
    .map((a) => {
      if (typeof a === "string") return a;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(" ");
  return out.length > TEXT_MAX ? out.slice(0, TEXT_MAX) + "…" : out;
}

function persistEntries(entries: LogEntry[]) {
  try {
    const slim = entries.slice(-PERSIST_MAX_ENTRIES).map((e) => ({
      i: e.id,
      t: e.ts,
      l: e.level,
      k: e.kind,
      x: e.text,
      m: e.meta,
    }));
    localStorage.setItem(PERSIST_KEY, JSON.stringify(slim));
  } catch {
    /* quota exceeded or unavailable */
  }
}

function restoreEntries(): LogEntry[] {
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((e: any) => ({
      id: e.i ?? 0,
      ts: e.t ?? 0,
      level: e.l ?? "log",
      kind: e.k ?? "console",
      text: e.x ?? "",
      meta: e.m,
    }));
  } catch {
    return [];
  }
}

export class DebugStore {
  private main: LogEntry[] = [];
  private errors: LogEntry[] = [];
  private subs = new Set<() => void>();
  private nextId = 1;
  private panelOpen = false;

  constructor() {
    const restored = restoreEntries();
    if (restored.length > 0) {
      this.main = restored;
      this.nextId = Math.max(...restored.map((e) => e.id), 0) + 1;
      this.errors = restored.filter((e) => e.kind === "error" || e.level === "error").slice(-MAX_ERROR);
    }
  }

  record(entry: { kind: LogKind; level: LogLevel; text: string; meta?: LogMeta }) {
    const e: LogEntry = {
      id: this.nextId++,
      ts: Date.now(),
      level: entry.level,
      kind: entry.kind,
      text: entry.text,
      meta: entry.meta,
    };
    this.main.push(e);
    if (this.main.length > MAX_MAIN) this.main.shift();
    if (entry.kind === "error" || entry.level === "error") {
      this.errors.push(e);
      if (this.errors.length > MAX_ERROR) this.errors.shift();
    }
    this.notify();
    persistEntries(this.main);
  }

  bootCheckpoint(stage: string) {
    this.record({
      kind: "console",
      level: "log",
      text: `[boot] ${stage} at ${new Date().toISOString()}`,
    });
  }

  recordConsole(level: LogLevel, args: unknown[]) {
    this.record({ kind: "console", level, text: stringifyArgs(args) });
  }

  recordError(payload: { text: string; stack?: string; source?: string }) {
    this.record({
      kind: "error",
      level: "error",
      text: truncate(payload.text, TEXT_MAX),
      meta: {
        stack: payload.stack ? truncate(payload.stack, STACK_MAX) : undefined,
        source: payload.source,
      },
    });
  }

  recordFetch(payload: {
    url: string;
    method: string;
    status: number;
    durationMs: number;
    responsePreview?: string;
  }) {
    const level: LogLevel =
      payload.status === 0 || payload.status >= 500
        ? "error"
        : payload.status >= 400
        ? "warn"
        : "log";
    this.record({
      kind: "fetch",
      level,
      text: `${payload.method} ${payload.url} → ${payload.status} (${payload.durationMs}ms)`,
      meta: {
        url: payload.url,
        method: payload.method,
        status: payload.status,
        durationMs: payload.durationMs,
        responsePreview: payload.responsePreview
          ? truncate(payload.responsePreview, META_MAX)
          : undefined,
      },
    });
  }

  recordWs(payload: { wsType: string; direction: "in" | "out"; wsPayload?: string }) {
    this.record({
      kind: "ws",
      level: payload.wsType === "error" ? "error" : "log",
      text: payload.wsType,
      meta: {
        wsType: payload.wsType,
        direction: payload.direction,
        wsPayload: payload.wsPayload ? truncate(payload.wsPayload, META_MAX) : undefined,
      },
    });
  }

  subscribe(fn: () => void) {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  }

  private notify() {
    this.subs.forEach((fn) => fn());
  }

  snapshot(): DebugSnapshot {
    return { main: this.main.slice(), errors: this.errors.slice() };
  }

  clear() {
    this.main = [];
    this.errors = [];
    this.notify();
  }

  openPanel() {
    if (this.panelOpen) return;
    this.panelOpen = true;
    this.notify();
  }

  closePanel() {
    if (!this.panelOpen) return;
    this.panelOpen = false;
    this.notify();
  }

  togglePanel() {
    this.panelOpen = !this.panelOpen;
    this.notify();
  }

  isOpen() {
    return this.panelOpen;
  }
}

declare global {
  interface Window {
    __sideloomDebugStore__?: DebugStore;
  }
}

export function getDebugStore(): DebugStore {
  if (typeof window === "undefined") return new DebugStore();
  if (!window.__sideloomDebugStore__) {
    window.__sideloomDebugStore__ = new DebugStore();
  }
  return window.__sideloomDebugStore__;
}
