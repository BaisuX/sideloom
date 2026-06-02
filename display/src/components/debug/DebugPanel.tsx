import { useState } from "react";
import {
  closeDebugPanel,
  getDebugStore,
  useDebugStore,
  type LogEntry,
} from "../../utils/debug";
import "./debug.css";

type Tab = "all" | "console" | "fetch" | "ws" | "error";

function pad(n: number, w = 2): string {
  return String(n).padStart(w, "0");
}

function formatTs(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

function levelTag(level: string): string {
  if (level === "error") return "ERR";
  if (level === "warn") return "WRN";
  if (level === "info") return "INF";
  return "LOG";
}

function showToast(msg: string) {
  try {
    const el = document.createElement("div");
    el.textContent = msg;
    el.style.cssText =
      "position:fixed;top:16px;left:50%;transform:translateX(-50%);background:var(--bg-primary);color:var(--text-normal);padding:8px 16px;border:1px solid var(--border);border-radius:6px;z-index:99999;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.15)";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  } catch {
    /* noop */
  }
}

async function exportLogs() {
  const json = JSON.stringify(getDebugStore().snapshot(), null, 2);
  try {
    await navigator.clipboard.writeText(json);
    showToast("已复制到剪贴板");
    return;
  } catch {
    /* fallback */
  }
  const ta = document.createElement("textarea");
  ta.value = json;
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  try {
    const ok = document.execCommand("copy");
    showToast(ok ? "已复制到剪贴板" : "复制失败");
  } catch {
    showToast("复制失败");
  }
  document.body.removeChild(ta);
}

export default function DebugPanel() {
  const { main, errors, open } = useDebugStore();
  const [tab, setTab] = useState<Tab>("all");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  if (!open) return null;

  const counts: Record<Tab, number> = {
    all: main.length,
    console: 0,
    fetch: 0,
    ws: 0,
    error: errors.length,
  };
  for (const e of main) {
    if (e.kind === "console" || e.kind === "fetch" || e.kind === "ws") counts[e.kind]++;
  }

  let list: LogEntry[] = [];
  if (tab === "all") list = main;
  else if (tab === "error") list = errors;
  else list = main.filter((e) => e.kind === tab);

  const tabs: { id: Tab; label: string }[] = [
    { id: "all", label: `全部(${counts.all})` },
    { id: "console", label: `Console(${counts.console})` },
    { id: "fetch", label: `网络(${counts.fetch})` },
    { id: "ws", label: `WS(${counts.ws})` },
    { id: "error", label: `错误(${counts.error})` },
  ];

  function toggleRow(id: number) {
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div
      className="dbg-panel"
      role="dialog"
      aria-modal="true"
      aria-label="调试控制台"
    >
      <div className="dbg-toolbar">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`dbg-tab ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <div className="dbg-spacer" />
        <button className="dbg-btn" onClick={exportLogs} title="复制 JSON 到剪贴板">
          导出
        </button>
        <button className="dbg-btn" onClick={() => getDebugStore().clear()}>
          清空
        </button>
        <button
          className="dbg-btn dbg-close"
          onClick={closeDebugPanel}
          aria-label="关闭调试面板"
        >
          ×
        </button>
      </div>
      <div className="dbg-list">
        {list.length === 0 && <div className="dbg-empty">暂无日志</div>}
        {list.map((e) => {
          const isExp = expanded.has(e.id);
          return (
            <div
              key={e.id}
              className={`dbg-row dbg-${e.level} dbg-kind-${e.kind}`}
              onClick={() => toggleRow(e.id)}
            >
              <div className="dbg-line">
                <span className="dbg-ts">{formatTs(e.ts)}</span>
                <span className="dbg-lvl">{levelTag(e.level)}</span>
                <span className="dbg-knd">{e.kind}</span>
                <span className="dbg-txt">{e.text}</span>
              </div>
              {isExp && e.meta && (
                <pre className="dbg-meta">{JSON.stringify(e.meta, null, 2)}</pre>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
