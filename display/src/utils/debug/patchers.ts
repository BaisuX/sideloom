import { getDebugStore, type LogLevel } from "./store";

declare global {
  interface AbortSignal {
    silent?: boolean;
  }
}

let consolePatched = false;
let errorsPatched = false;
let fetchPatched = false;

const ORIGINAL: Record<LogLevel, (...args: unknown[]) => void> = {
  log: console.log.bind(console),
  info: console.info.bind(console),
  warn: console.warn.bind(console),
  error: console.error.bind(console),
};

export function patchConsole() {
  if (consolePatched) return;
  consolePatched = true;
  const store = getDebugStore();
  (["log", "info", "warn", "error"] as const).forEach((level) => {
    (console as unknown as Record<LogLevel, (...args: unknown[]) => void>)[level] = (
      ...args: unknown[]
    ) => {
      try {
        ORIGINAL[level].apply(console, args);
      } catch {
        /* swallow */
      }
      store.recordConsole(level, args);
    };
  });
}

export function patchErrors() {
  if (errorsPatched) return;
  errorsPatched = true;
  const store = getDebugStore();
  window.addEventListener("error", (e) => {
    store.recordError({
      text: e.message || (e.error ? String(e.error) : "unknown error"),
      stack: e.error instanceof Error ? e.error.stack : undefined,
      source: "window.onerror",
    });
  });
  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason;
    let text: string;
    if (typeof reason === "string") text = reason;
    else if (reason instanceof Error) text = reason.message;
    else {
      try {
        text = JSON.stringify(reason);
      } catch {
        text = String(reason);
      }
    }
    const stack = reason instanceof Error ? reason.stack : undefined;
    store.recordError({ text, stack, source: "unhandledrejection" });
  });
}

export function patchFetch() {
  if (fetchPatched) return;
  fetchPatched = true;
  const originalFetch = window.fetch.bind(window);
  const store = getDebugStore();
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const start = Date.now();
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.href
        : input.url;
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const silent = (init?.signal as any)?.silent === true;
    try {
      const res = await originalFetch(input, init);
      const duration = Date.now() - start;
      if (!silent) {
        const ct = res.headers.get("content-type") || "";
        let preview = "";
        if (/json|text|xml/.test(ct) && res.body) {
          try {
            const cloned = res.clone();
            const text = await cloned.text();
            preview = text.slice(0, META_PREVIEW);
          } catch {
            /* binary or unreadable */
          }
        }
        store.recordFetch({ url, method, status: res.status, durationMs: duration, responsePreview: preview });
      }
      return res;
    } catch (e) {
      const duration = Date.now() - start;
      if (!silent) {
        store.recordFetch({ url, method, status: 0, durationMs: duration, responsePreview: String(e) });
      }
      throw e;
    }
  };
}

const META_PREVIEW = 200;
