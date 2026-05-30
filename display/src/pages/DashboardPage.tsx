import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useWebSocket, wsSend } from "../hooks/useWebSocket";
import { parseTasks, parseMarkdown, PRIO_LABEL } from "../utils/parse";
import { getDateInfo, formatPomo } from "../utils/time";
import { getStore, setStore } from "../utils/store";
import type { TaskItem } from "../utils/parse";
import type { NoteBlock } from "../utils/parse";
import "./DashboardPage.css";

const POMO_TOTAL = 25 * 60;

export function DashboardPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isDemo = searchParams.get("demo") === "1";
  const wsUrl = searchParams.get("ws") || (getStore().wsUrl as string) || null;

  const { connected, onMessage, retryIn, isStale } = useWebSocket(isDemo ? null : wsUrl);

  const [clockTime, setClockTime] = useState("--:--");
  const [dateSolar, setDateSolar] = useState("");
  const [dateLunar, setDateLunar] = useState("");
  const [analogAngles, setAnalogAngles] = useState({ h: 0, m: 0, s: 0 });

  const [pomoSeconds, setPomoSeconds] = useState(POMO_TOTAL);
  const [pomoRunning, setPomoRunning] = useState(false);
  const pomoRef = useRef(POMO_TOTAL);
  const pomoRunningRef = useRef(false);

  const [tasksMap, setTasksMap] = useState<Map<string, TaskItem[]>>(new Map());
  const [activeList, setActiveList] = useState<string>("主清单");
  const [syncedTasks, setSyncedTasks] = useState<TaskItem[]>([]);
  const [noteBlocks, setNoteBlocks] = useState<NoteBlock[]>([]);
  const [lastSync, setLastSync] = useState("");

  const [activeTab, setActiveTab] = useState<"notes" | "sync-tasks">("notes");
  const [mobilePanel, setMobilePanel] = useState<"clock" | "notes" | "todos">("clock");

  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [burnShift, setBurnShift] = useState(0);
  const [wakeActive, setWakeActive] = useState(false);
  const [burnActive, setBurnActive] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "follow">(() => {
    return (getStore().themeMode as "light" | "dark" | "follow") || "follow";
  });

  const [layoutMode, setLayoutMode] = useState<"tab" | "stack" | "auto">(() => {
    return (getStore().layoutMode as "tab" | "stack" | "auto") || "auto";
  });

  const [effectiveLayout, setEffectiveLayout] = useState<"tab" | "stack">("tab");

  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstall, setShowInstall] = useState(false);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
      setShowInstall(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const doInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") showToast("已安装到主屏幕");
    setInstallPrompt(null);
    setShowInstall(false);
  };

  useEffect(() => {
    if (layoutMode !== "auto") {
      setEffectiveLayout(layoutMode);
      return;
    }
    const mq = window.matchMedia("(orientation: portrait)");
    const update = () => setEffectiveLayout(mq.matches ? "tab" : "stack");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [layoutMode]);

  // Apply theme to root
  useEffect(() => {
    if (themeMode === "light") {
      document.documentElement.removeAttribute("data-theme");
    } else if (themeMode === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    }
    // "follow" — don't force, let theme:update message decide
  }, [themeMode]);

  function setTheme(mode: "light" | "dark" | "follow") {
    setThemeMode(mode);
    setStore({ ...getStore(), themeMode: mode });
    const root = document.documentElement.style;
    if (mode !== "follow") {
      root.removeProperty("--bg");
      root.removeProperty("--bg-primary");
      root.removeProperty("--bg-secondary");
      root.removeProperty("--border");
      root.removeProperty("--text-normal");
      root.removeProperty("--text-muted");
      root.removeProperty("--text-faint");
      root.removeProperty("--accent");
      if (mode === "dark") {
        document.documentElement.setAttribute("data-theme", "dark");
      } else {
        document.documentElement.removeAttribute("data-theme");
      }
    }
  }

  function setLayout(mode: "tab" | "stack" | "auto") {
    setLayoutMode(mode);
    setStore({ ...getStore(), layoutMode: mode });
    showToast(mode === "auto" ? "布局: 跟随系统" : mode === "tab" ? "布局: Tab 切换" : "布局: 垂直堆叠");
  }

  // ---- WebSocket message handler ----
  useEffect(() => {
    if (isDemo) return;
    const unsub = onMessage((msg) => {
      if (msg.type === "kanban:update") {
        const { content, name } = msg.payload as { name?: string; content?: string };
        const parsed = parseTasks(content || "");

        if (parsed.length > 0) {
          setTasksMap((prev) => {
            const next = new Map(prev);
            next.set(name || "主清单", parsed);
            return next;
          });
          setActiveList(name || "主清单");
          setSyncedTasks(parsed);
        } else if (content) {
          setNoteBlocks(parseMarkdown(content));
        } else {
          setNoteBlocks([]);
        }
        setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
        wsSend({ type: "kanban:ack", payload: {} });
      }

      if (msg.type === "note:update") {
        const { content } = msg.payload as { title?: string; content?: string };
        if (content) {
          setNoteBlocks(parseMarkdown(content));
        }
        setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
      }

      if (msg.type === "theme:update" && themeMode === "follow") {
        const payload = msg.payload as any;
        const mode = payload.mode as string;
        if (mode === "dark") {
          document.documentElement.setAttribute("data-theme", "dark");
        } else {
          document.documentElement.removeAttribute("data-theme");
        }
        if (payload.colors) {
          const c = payload.colors as Record<string, string>;
          const root = document.documentElement.style;
          if (c.bg) root.setProperty("--bg", c.bg);
          if (c.bg) root.setProperty("--bg-primary", c.bg);
          if (c.bgSecondary) root.setProperty("--bg-secondary", c.bgSecondary);
          if (c.border) root.setProperty("--border", c.border);
          if (c.textNormal) root.setProperty("--text-normal", c.textNormal);
          if (c.textMuted) root.setProperty("--text-muted", c.textMuted);
          if (c.textFaint) root.setProperty("--text-faint", c.textFaint);
          if (c.accent) root.setProperty("--accent", c.accent);
        }
      }
    });
    return unsub;
  }, [isDemo, onMessage, themeMode]);

  // ---- Demo data ----
  useEffect(() => {
    if (!isDemo) return;
    const demoMap = new Map<string, TaskItem[]>();
    demoMap.set("工作", [
      { id: "d1", label: "项目进度汇报", priority: "high", due: "2026-05-31", done: false },
      { id: "d2", label: "产品需求评审", priority: "high", due: "2026-06-02", done: false },
    ]);
    demoMap.set("生活", [
      { id: "d3", label: "健身锻炼", priority: "medium", due: "2026-06-01", done: false },
      { id: "d4", label: "给妈妈打电话", priority: "low", due: "2026-05-29", done: true },
    ]);
    demoMap.set("学习", [
      { id: "d5", label: "学习设计系统", priority: "medium", due: "2026-06-03", done: false },
    ]);
    setTasksMap(demoMap);
    setSyncedTasks([...(demoMap.get("工作") || [])]);
    setNoteBlocks(parseMarkdown("## 今日重点\n\n### 上午\n- 完成 Core 的 WebSocket Hub\n- 修复推送时序问题\n\n### 下午\n- 手机端 UI 开发\n- 三端联调测试"));
    setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
  }, [isDemo]);

  // ---- Clock ----
  useEffect(() => {
    const tick = () => {
      const info = getDateInfo();
      setClockTime(info.time);
      setDateSolar(info.solar);
      setDateLunar(info.lunar);
      setAnalogAngles({ h: info.hourAngle, m: info.minAngle, s: info.secAngle });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // ---- Pomodoro ----
  useEffect(() => {
    if (!pomoRunning) return;
    const id = setInterval(() => {
      const prev = pomoRef.current;
      if (prev <= 0) {
        setPomoRunning(false);
        pomoRunningRef.current = false;
        if (Notification.permission === "granted") {
          new Notification("番茄钟完成", { body: "休息一下！", icon: "/favicon.svg" });
        }
        if (typeof navigator.vibrate === "function") {
          navigator.vibrate([200, 100, 200]);
        }
        return;
      }
      const next = prev - 1;
      pomoRef.current = next;
      setPomoSeconds(next);
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning]);

  const pomoStart = () => {
    if (pomoRunningRef.current) return;
    if (Notification.permission === "default") {
      Notification.requestPermission();
    }
    if (pomoRef.current <= 0) { pomoRef.current = POMO_TOTAL; setPomoSeconds(POMO_TOTAL); }
    pomoRunningRef.current = true;
    setPomoRunning(true);
  };
  const pomoPause = () => { pomoRunningRef.current = false; setPomoRunning(false); };
  const pomoReset = () => {
    pomoRunningRef.current = false;
    setPomoRunning(false);
    pomoRef.current = POMO_TOTAL;
    setPomoSeconds(POMO_TOTAL);
  };

  // ---- Burn-in Protection ----
  useEffect(() => {
    if (!burnActive) { setBurnShift(0); return; }
    const id = setInterval(() => setBurnShift([2, -1, 0][Math.floor(Math.random() * 3)]), 60000);
    return () => clearInterval(id);
  }, [burnActive]);

  // ---- Toast ----
  const showToast = useCallback((msg: string, error?: boolean) => {
    setToast({ msg, error });
    setTimeout(() => setToast(null), 2200);
  }, []);

  // ---- Wake Lock ----
  const toggleWake = async () => {
    if (wakeActive) {
      setWakeActive(false);
      showToast("常亮已关闭");
      return;
    }
    try {
      await (navigator as any).wakeLock?.request("screen");
      setWakeActive(true);
      showToast("常亮已开启");
    } catch {
      showToast("常亮不支持此设备", true);
    }
  };

  const toggleBurn = () => {
    const next = !burnActive;
    setBurnActive(next);
    showToast(next ? "烧屏防护已开启" : "烧屏防护已关闭");
  };

  const reconnect = () => {
    if (wsUrl) {
      showToast("重新连接中…");
      window.location.reload();
    }
  };

  const goPair = () => navigate("/");

  const activeTasks = tasksMap.get(activeList) || [];
  const doneCount = activeTasks.filter((t) => t.done).length;

  function handPos(angle: number, len: number) {
    const rad = ((angle - 90) * Math.PI) / 180;
    return { x: 32 + len * Math.cos(rad), y: 32 + len * Math.sin(rad) };
  }
  const hh = handPos(analogAngles.h, 16);
  const mh = handPos(analogAngles.m, 22);
  const sh = handPos(analogAngles.s, 24);

  return (
    <div className="dashboard" style={{ transform: `translate(${burnShift}px, ${burnShift}px)` }}>
      {/* Status Bar */}
      <div className="status-bar">
        <div className="status-left">
          <span className={`status-dot ${connected || isDemo ? "on" : retryIn !== null ? "reconnecting" : "off"}`} />
          <span className="status-text">
            {isDemo ? "演示模式" : connected ? "已连接" : retryIn !== null ? `重连中 (${retryIn}s)` : "未连接 · 数据可能过期"}
          </span>
        </div>
        <span className="status-time">{clockTime}</span>
      </div>

      {/* Content Grid */}
      <div className={`main-grid layout-${effectiveLayout}`}>
        {/* Mobile Tab Bar */}
        <div className="mobile-tab-bar">
          <button className={`mobile-tab ${mobilePanel === "clock" ? "active" : ""}`} onClick={() => setMobilePanel("clock")}>⏰ 时间</button>
          <button className={`mobile-tab ${mobilePanel === "notes" ? "active" : ""}`} onClick={() => setMobilePanel("notes")}>📝 笔记</button>
          <button className={`mobile-tab ${mobilePanel === "todos" ? "active" : ""}`} onClick={() => setMobilePanel("todos")}>📋 待办</button>
        </div>

        {/* Panel: Clock + Pomodoro */}
        <div className={`col-left panel-clock ${effectiveLayout === "tab" && mobilePanel !== "clock" ? "panel-hidden" : ""}`}>
          <div className="card clock-card">
            <div className="clock-inner">
              <div className="clock-digital-wrap">
                <span className="clock-digital">{clockTime}</span>
                <span className="clock-date">{dateSolar}</span>
                <span className="clock-lunar">{dateLunar}</span>
              </div>
              <svg width="46" height="46" viewBox="0 0 64 64" className="analog-svg">
                <circle cx="32" cy="32" r="27" fill="none" stroke="#e2e4e9" strokeWidth="3" />
                <line x1="32" y1="32" x2={hh.x} y2={hh.y} stroke="#2e3338" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="32" y1="32" x2={mh.x} y2={mh.y} stroke="#7c8391" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="32" y1="32" x2={sh.x} y2={sh.y} stroke="#ef4444" strokeWidth="0.8" strokeLinecap="round" />
                <circle cx="32" cy="32" r="2" fill="#6c6cf0" />
              </svg>
            </div>
          </div>
          <div className="card pomo-card">
            <div className="card-header">
              <span className="card-title">番茄钟</span>
              <span className="card-badge red">FOCUS</span>
            </div>
            <div className="pomo-body">
              <svg width="54" height="54" viewBox="0 0 72 72" className="pomo-svg" role="img" aria-label={`番茄钟 ${formatPomo(pomoSeconds)}`}>
                <circle cx="36" cy="36" r="27" fill="none" stroke="#e2e4e9" strokeWidth="5" />
                <circle cx="36" cy="36" r="27" fill="none" stroke="#ef4444" strokeWidth="5"
                  strokeDasharray="169.6"
                  strokeDashoffset={169.6 * (1 - pomoSeconds / POMO_TOTAL)}
                  strokeLinecap="round" transform="rotate(-90 36 36)" />
              </svg>
              <span className="pomo-timer">{formatPomo(pomoSeconds)}</span>
            </div>
            <div className="pomo-actions">
              <button className="btn" onClick={pomoPause}>暂停</button>
              <button className="btn accent" onClick={pomoStart}>{pomoRunning ? "运行中" : "开始"}</button>
              <button className="btn" onClick={pomoReset} aria-label="重置番茄钟">重置</button>
            </div>
          </div>
        </div>

        {/* Panel: Notes + Sync Tasks */}
        <div className={`card kanban-card panel-notes ${effectiveLayout === "tab" && mobilePanel !== "notes" ? "panel-hidden" : ""}`}>
          <div className="kanban-tabs">
            <button className={`kanban-tab ${activeTab === "notes" ? "active" : ""}`} onClick={() => setActiveTab("notes")}>当前笔记</button>
            <button className={`kanban-tab ${activeTab === "sync-tasks" ? "active" : ""}`} onClick={() => setActiveTab("sync-tasks")}>同步任务</button>
          </div>
          <div className="card-scroll">
            {activeTab === "notes" ? (
              <div className="note-view">
                {noteBlocks.length === 0 ? (
                  <div className="task-empty">等待 Obsidian 推送笔记…</div>
                ) : (
                  noteBlocks.map((b, i) => {
                    if (b.type === "h3") return <h3 key={i} className="note-h3">{b.value}</h3>;
                    if (b.type === "h4") return <h4 key={i} className="note-h4">{b.value}</h4>;
                    if (b.type === "li") return <div key={i} className="note-li">  {b.value}</div>;
                    if (b.type === "quote") return <div key={i} className="note-quote">{b.value}</div>;
                    return <div key={i} className="note-text">{b.value}</div>;
                  })
                )}
              </div>
            ) : (
              <>
                {lastSync && <div className="sync-time">上次同步: {lastSync}</div>}
                {syncedTasks.length === 0 ? (
                  <div className="task-empty">等待同步…</div>
                ) : (
                  syncedTasks.map((t) => <TaskRow key={t.id} task={t} />)
                )}
              </>
            )}
          </div>
        </div>

        {/* Panel: Todos */}
        <div className={`card todo-card panel-todos ${effectiveLayout === "tab" && mobilePanel !== "todos" ? "panel-hidden" : ""}`}>
          <div className="card-header">
            <span className="card-title">待办清单</span>
            <span className="card-badge">{activeTasks.length ? `${doneCount}/${activeTasks.length}` : "0"}</span>
          </div>
          {tasksMap.size > 1 && (
            <div className="todo-tabs">
              {Array.from(tasksMap.keys()).map((name) => (
                <button key={name} className={`todo-tab ${name === activeList ? "active" : ""}`} onClick={() => setActiveList(name)}>{name}</button>
              ))}
            </div>
          )}
          <div className="card-scroll">
            {activeTasks.length === 0 ? (
              <div className="task-empty">等待 Obsidian 推送待办清单…</div>
            ) : (
              activeTasks.map((t) => <TaskRow key={t.id} task={t} />)
            )}
          </div>
        </div>
      </div>

      {/* Dock */}
      <div className="dock-row">
        <button className="dock-btn" onClick={reconnect} aria-label="重新连接">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/></svg>
        </button>
        <button className="dock-btn" onClick={goPair} aria-label="重新配对">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12" y2="18.01"/></svg>
        </button>
        <button className={`dock-btn ${wakeActive ? "active" : ""}`} onClick={toggleWake} aria-label="常亮模式">
          <svg viewBox="0 0 24 24" fill={wakeActive ? "var(--accent)" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
        </button>
        <button className={`dock-btn ${burnActive ? "active" : ""}`} onClick={toggleBurn} aria-label="烧屏防护">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        </button>
        <button className={`dock-btn ${showSettings ? "active" : ""}`} onClick={() => setShowSettings((v) => !v)} aria-label="设置">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        </button>
        {showInstall && (
          <button className="dock-btn install-btn" onClick={doInstall} aria-label="安装应用">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </button>
        )}
      </div>

      {/* Toast */}
      {isStale && !isDemo && (
        <div className="stale-overlay">
          <div className="stale-overlay-text">数据可能不是最新 · 正在重连...</div>
        </div>
      )}

      {toast && <output className={`toast ${toast.error ? "error" : ""}`} aria-live="polite">{toast.msg}</output>}

      {/* Settings Menu */}
      {showSettings && (
        <div className="settings-menu">
          <div className="menu-title">显示主题</div>
          <label>
            <input type="radio" name="theme" checked={themeMode === "light"} onChange={() => setTheme("light")} />
            浅色
          </label>
          <label>
            <input type="radio" name="theme" checked={themeMode === "dark"} onChange={() => setTheme("dark")} />
            深色
          </label>
          <label>
            <input type="radio" name="theme" checked={themeMode === "follow"} onChange={() => setTheme("follow")} />
            跟随 Obsidian
          </label>
          <div className="menu-title" style={{ marginTop: 12 }}>布局模式</div>
          <label>
            <input type="radio" name="layout" checked={layoutMode === "auto"} onChange={() => setLayout("auto")} />
            跟随系统
          </label>
          <label>
            <input type="radio" name="layout" checked={layoutMode === "tab"} onChange={() => setLayout("tab")} />
            Tab 切换
          </label>
          <label>
            <input type="radio" name="layout" checked={layoutMode === "stack"} onChange={() => setLayout("stack")} />
            垂直堆叠
          </label>
        </div>
      )}
    </div>
  );
}

function TaskRow({ task }: { task: TaskItem }) {
  return (
    <div className={`task-item ${task.done ? "done" : ""}`} role="button" tabIndex={0} aria-label={`${task.done ? "已完成：" : ""}${task.label}`}>
      <div className="task-check" aria-hidden="true">{task.done ? "✓" : ""}</div>
      <div className="task-body">
        <span className="task-label">{task.label}</span>
        <div className="task-meta">
          <span className={`task-priority ${task.priority}`}>{PRIO_LABEL[task.priority]}</span>
          {task.due && <span className="task-due">{task.due}</span>}
        </div>
      </div>
    </div>
  );
}