import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import useEmblaCarousel from "embla-carousel-react";
import { useWebSocket, wsSend } from "../hooks/useWebSocket";
import { parseTasks, parseMarkdown, PRIO_LABEL } from "../utils/parse";
import { getDateInfo, formatPomo } from "../utils/time";
import { getStore, setStore } from "../utils/store";
import { useLongPress } from "../hooks/useLongPress";
import { openDebugPanel } from "../utils/debug";
import type { TaskItem } from "../utils/parse";
import type { NoteBlock } from "../utils/parse";
import "./DashboardPage.css";

const POMO_FOCUS_DEFAULT = 25;
const POMO_BREAK_DEFAULT = 5;
const hasNotification = typeof Notification !== "undefined";

function notifyPomo(title: string, body: string) {
  if (!hasNotification || Notification.permission !== "granted") return;
  try { new Notification(title, { body, icon: "/favicon.svg" }); } catch {}
}

type LayoutMode = "auto" | "portrait" | "landscape";
type EffectiveLayout = "portrait" | "landscape";
type PanelKey = "clock" | "notes" | "todos";
const PANEL_ORDER: PanelKey[] = ["clock", "notes", "todos"];
const PANEL_LABELS: Record<PanelKey, string> = { clock: "⏰ 时间", notes: "📝 笔记", todos: "📋 待办" };

type ActiveNote = {
  path: string;
  title: string;
  content: string;
  blocks: NoteBlock[];
};

function getPlus(): any {
  return typeof window !== "undefined" ? (window as any).plus : undefined;
}

function lockOrientation(mode: LayoutMode) {
  const plus = getPlus();
  if (!plus?.screen) return;
  try {
    if (mode === "portrait") {
      plus.screen.lockOrientation("portrait-primary");
    } else if (mode === "landscape") {
      plus.screen.lockOrientation("landscape-primary");
    } else {
      plus.screen.unlockOrientation();
    }
  } catch (e) {
    console.warn("[Display] 锁屏方向失败", e);
  }
}

export function DashboardPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isDemo = searchParams.get("demo") === "1";
  const wsUrl = searchParams.get("ws") || (getStore().wsUrl as string) || null;

  const { connected, onMessage, retryIn, isStale } = useWebSocket(isDemo ? null : wsUrl);

  const [clockTime, setClockTime] = useState("--:--");
  const [clockSeconds, setClockSeconds] = useState("00");
  const [dateSolar, setDateSolar] = useState("");
  const [dateLunar, setDateLunar] = useState("");
  const [analogAngles, setAnalogAngles] = useState({ h: 0, m: 0, s: 0 });

  const [pomoFocusMin, setPomoFocusMin] = useState(() => {
    const stored = getStore().pomoFocusMin;
    return typeof stored === "number" && stored > 0 ? stored : POMO_FOCUS_DEFAULT;
  });
  const [pomoBreakMin, setPomoBreakMin] = useState(() => {
    const stored = getStore().pomoBreakMin;
    return typeof stored === "number" && stored > 0 ? stored : POMO_BREAK_DEFAULT;
  });
  const [pomoSeconds, setPomoSeconds] = useState(pomoFocusMin * 60);
  const [pomoTotal, setPomoTotal] = useState(pomoFocusMin * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoMode, setPomoMode] = useState<"focus" | "break">("focus");
  const [pomoSetup, setPomoSetup] = useState(false);
  const pomoRef = useRef(pomoFocusMin * 60);
  const pomoRunningRef = useRef(false);
  const pomoTotalRef = useRef(pomoFocusMin * 60);
  const pomoModeRef = useRef<"focus" | "break">("focus");

  const [tasksMap, setTasksMap] = useState<Map<string, TaskItem[]>>(new Map());
  const [activeList, setActiveList] = useState<string>("主清单");
  const [activeNote, setActiveNote] = useState<ActiveNote | null>(null);
  const [noteStatus, setNoteStatus] = useState<"idle" | "loading" | "error">("idle");
  const [lastSync, setLastSync] = useState("");
  const [mobilePanel, setMobilePanel] = useState<"clock" | "notes" | "todos">("clock");

  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [burnShift, setBurnShift] = useState(0);
  const [wakeActive, setWakeActive] = useState(false);
  const [burnActive, setBurnActive] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "follow">(() => {
    return (getStore().themeMode as "light" | "dark" | "follow") || "follow";
  });

  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => {
    return (getStore().layoutMode as LayoutMode) || "auto";
  });
  const [sortMode, setSortMode] = useState<string>(() => {
    return (getStore().todoSortMode as string) || "default";
  });

  const [effectiveLayout, setEffectiveLayout] = useState<EffectiveLayout>("portrait");
  const wakeLockRef = useRef<any>(null);

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, skipSnaps: false });

  // sync embla index ↔ mobilePanel
  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => {
      const idx = emblaApi.selectedScrollSnap();
      setMobilePanel(PANEL_ORDER[idx] || "clock");
    };
    emblaApi.on("select", onSelect);
    return () => { emblaApi.off("select", onSelect); };
  }, [emblaApi]);

  const scrollToPanel = useCallback(
    (key: PanelKey) => {
      const idx = PANEL_ORDER.indexOf(key);
      if (idx >= 0 && emblaApi) emblaApi.scrollTo(idx);
    },
    [emblaApi]
  );

  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstall, setShowInstall] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ panel?: PanelKey }>).detail;
      const panel = detail?.panel;
      if (!panel) return;
      setMobilePanel(panel);
      scrollToPanel(panel);
    };
    document.addEventListener("sideloom:panel-switch", handler as EventListener);
    return () => document.removeEventListener("sideloom:panel-switch", handler as EventListener);
  }, [scrollToPanel]);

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
      lockOrientation(layoutMode);
      return;
    }
    // 解锁旋转（仅 APK 有效）
    lockOrientation("auto");
    const mq = window.matchMedia("(orientation: portrait)");
    const update = () => setEffectiveLayout(mq.matches ? "portrait" : "landscape");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [layoutMode]);

  useEffect(() => {
    if (effectiveLayout === "portrait" && emblaApi) {
      emblaApi.reInit();
    }
  }, [effectiveLayout, emblaApi]);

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

  function setLayout(mode: LayoutMode) {
    setLayoutMode(mode);
    setStore({ ...getStore(), layoutMode: mode });
    const names: Record<LayoutMode, string> = { auto: "跟随系统", portrait: "竖屏模式", landscape: "横屏模式" };
    showToast(`布局: ${names[mode]}`);
  }

  // ---- WebSocket message handler ----
  useEffect(() => {
    if (isDemo) return;
    const unsub = onMessage((msg) => {
      if (msg.type === "kanban:update" || msg.type === "kanban:sync") {
        const { content, name } = msg.payload as { name?: string; content?: string };
        const parsed = parseTasks(content || "");
        setTasksMap((prev) => {
          const next = new Map(prev);
          next.set(name || "主清单", parsed);
          return next;
        });
        setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
        wsSend({ type: "kanban:ack", payload: {} });
      }

      if (msg.type === "note:error") {
        const { path, message } = msg.payload as { path?: string; message?: string };
        setActiveNote(null);
        setNoteStatus("error");
        setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
      }

      if (msg.type === "note:update" || msg.type === "note:sync") {
        const { path, title, content } = msg.payload as { path?: string; title?: string; content?: string };
        if (typeof content === "string") {
          setActiveNote({
            path: path || "",
            title: title || (path?.split("/").pop() ?? "?????"),
            content,
            blocks: parseMarkdown(content),
          });
          setNoteStatus("idle");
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
      { id: "d1", label: "项目进度汇报", priority: "high", due: "2026-05-31", done: false, completedAt: "", children: [] },
      { id: "d2", label: "产品需求评审", priority: "high", due: "2026-06-02", done: false, completedAt: "", children: [] },
    ]);
    demoMap.set("生活", [
      { id: "d3", label: "健身锻炼", priority: "medium", due: "2026-06-01", done: false, completedAt: "", children: [] },
      { id: "d4", label: "给妈妈打电话", priority: "low", due: "2026-05-29", done: true, completedAt: "2026-05-29", children: [] },
    ]);
    demoMap.set("学习", [
      { id: "d5", label: "学习设计系统", priority: "medium", due: "2026-06-03", done: false, completedAt: "", children: [] },
    ]);
    setTasksMap(demoMap);
    const demoContent = "## 今日重点\n\n### 上午\n- 完成 Core 的 WebSocket Hub\n- 修复推送时序问题\n\n### 下午\n- 手机端 UI 开发\n- 三端联调测试";
    setActiveNote({
      path: "demo/today.md",
      title: "今日重点",
      content: demoContent,
      blocks: parseMarkdown(demoContent),
    });
    setNoteStatus("idle");
    setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
  }, [isDemo]);

  // ---- Clock ----
  useEffect(() => {
    const tick = () => {
      const info = getDateInfo();
      setClockTime(info.time);
      setClockSeconds(info.seconds);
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
        if (pomoModeRef.current === "focus") {
          setPomoMode("break");
          pomoModeRef.current = "break";
          const total = pomoBreakMin * 60;
          pomoRef.current = total;
          pomoTotalRef.current = total;
          setPomoSeconds(total);
          setPomoTotal(total);
          notifyPomo("番茄钟完成", "休息一下！");
          if (typeof navigator.vibrate === "function") {
            navigator.vibrate([200, 100, 200]);
          }
        } else {
          setPomoMode("focus");
          pomoModeRef.current = "focus";
          const total = pomoFocusMin * 60;
          pomoRef.current = total;
          pomoTotalRef.current = total;
          setPomoSeconds(total);
          setPomoTotal(total);
          notifyPomo("休息结束", "开始专注！");
          if (typeof navigator.vibrate === "function") {
            navigator.vibrate([200, 100, 200]);
          }
        }
        return;
      }
      const next = prev - 1;
      pomoRef.current = next;
      setPomoSeconds(next);
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning, pomoFocusMin, pomoBreakMin]);

  const pomoStart = () => {
    if (pomoRunningRef.current) return;
    if (hasNotification && Notification.permission === "default") {
      Notification.requestPermission();
    }
    if (pomoRef.current <= 0) {
      pomoRef.current = pomoTotalRef.current;
      setPomoSeconds(pomoTotalRef.current);
    }
    pomoRunningRef.current = true;
    setPomoRunning(true);
    setPomoSetup(false);
  };
  const pomoPause = () => { pomoRunningRef.current = false; setPomoRunning(false); };
  const pomoReset = () => {
    pomoRunningRef.current = false;
    setPomoRunning(false);
    pomoModeRef.current = "focus";
    setPomoMode("focus");
    const total = pomoFocusMin * 60;
    pomoRef.current = total;
    pomoTotalRef.current = total;
    setPomoSeconds(total);
    setPomoTotal(total);
  };
  const pomoSaveSettings = (focus: number, brk: number) => {
    setPomoFocusMin(focus);
    setPomoBreakMin(brk);
    pomoModeRef.current = "focus";
    setPomoMode("focus");
    setPomoRunning(false);
    pomoRunningRef.current = false;
    const total = focus * 60;
    pomoRef.current = total;
    pomoTotalRef.current = total;
    setPomoSeconds(total);
    setPomoTotal(total);
    const store = getStore();
    setStore({ ...store, pomoFocusMin: focus, pomoBreakMin: brk });
    setPomoSetup(false);
    showToast("番茄钟设置已保存");
  };

  // ---- Burn-in Protection ----
  useEffect(() => {
    if (!burnActive) { setBurnShift(0); return; }
    const id = setInterval(() => setBurnShift([2, -1, 0][Math.floor(Math.random() * 3)]), 60000);
    return () => clearInterval(id);
  }, [burnActive]);

  useEffect(() => {
    return () => {
      try {
        wakeLockRef.current?.release?.();
      } catch {
        /* ignore unload cleanup */
      }
      wakeLockRef.current = null;
    };
  }, []);

  // ---- Toast ----
  const showToast = useCallback((msg: string, error?: boolean) => {
    setToast({ msg, error });
    setTimeout(() => setToast(null), 2200);
  }, []);

  // ---- Wake Lock ----
  const toggleWake = async () => {
    if (wakeActive) {
      try {
        await wakeLockRef.current?.release?.();
      } catch (e) {
        console.warn("[Display] 释放常亮锁失败", e);
      }
      wakeLockRef.current = null;
      setWakeActive(false);
      showToast("常亮已关闭");
      return;
    }
    try {
      const sentinel = await (navigator as any).wakeLock?.request("screen");
      if (!sentinel) {
        showToast("常亮不支持此设备", true);
        return;
      }
      wakeLockRef.current = sentinel;
      sentinel.addEventListener?.("release", () => {
        wakeLockRef.current = null;
        setWakeActive(false);
      });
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
  const activeTaskTotal = countTasks(activeTasks);
  const doneCount = countDoneTasks(activeTasks);

  function sortedTasks(list: TaskItem[]): TaskItem[] {
    if (sortMode === "default") return list;
    if (sortMode === "priority") {
      const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
      return [...list].sort((a, b) => (order[a.priority] ?? 1) - (order[b.priority] ?? 1));
    }
    if (sortMode === "due") {
      return [...list].sort((a, b) => {
        if (!a.due && !b.due) return 0;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      });
    }
    return list;
  }

  function cycleSort() {
    const order = ["default", "priority", "due"];
    const next = order[(order.indexOf(sortMode) + 1) % order.length];
    const store = getStore();
    setStore({ ...store, todoSortMode: next });
    setSortMode(next);
  }

  const statusDotRef = useRef<HTMLSpanElement>(null);
  const openDebug = useCallback(() => openDebugPanel(), []);
  useLongPress(statusDotRef, 3000, openDebug);

  return (
    <div className="dashboard" style={{ transform: `translate(${burnShift}px, ${burnShift}px)` }}>
      {/* Status Bar */}
      <div className="status-bar">
        <div className="status-left">
          <span ref={statusDotRef} className={`status-dot ${connected || isDemo ? "on" : retryIn !== null ? "reconnecting" : "off"}`} />
          <span className="status-text">
            {isDemo ? "演示模式" : connected ? "已连接" : retryIn !== null ? `重连中 (${retryIn}s)` : "未连接 · 数据可能过期"}
          </span>
        </div>
      </div>

      {/* Content Grid */}
      <div className={`main-grid layout-${effectiveLayout}`}>
        {/* Portrait: embla carousel */}
        {effectiveLayout === "portrait" ? (
          <div className="embla" ref={emblaRef}>
            <div className="embla__container">
              <div className="embla__slide"><ClockPomoPanel pomoFocusMin={pomoFocusMin} pomoBreakMin={pomoBreakMin} pomoSeconds={pomoSeconds} pomoTotal={pomoTotal} pomoRunning={pomoRunning} pomoMode={pomoMode} pomoSetup={pomoSetup} analogAngles={analogAngles} clockTime={clockTime} clockSeconds={clockSeconds} dateSolar={dateSolar} dateLunar={dateLunar} pomoStart={pomoStart} pomoPause={pomoPause} pomoReset={pomoReset} pomoSaveSettings={(f,b) => pomoSaveSettings(f,b)} setPomoSetup={setPomoSetup} /></div>
              <div className="embla__slide"><NotesPanel activeNote={activeNote} noteStatus={noteStatus} /></div>
              <div className="embla__slide"><TodosPanel todos={activeTasks} doneCount={doneCount} totalCount={activeTaskTotal} sortMode={sortMode} cycleSort={cycleSort} tasksMap={tasksMap} activeList={activeList} setActiveList={setActiveList} isDemo={isDemo} connected={connected} setTasksMap={setTasksMap} setNoteStatus={setNoteStatus} activeNotePath={activeNote?.path ?? ""} /></div>
            </div>
          </div>
        ) : null}

        {/* Landscape: three-column stack */}
        {effectiveLayout === "landscape" ? (
          <>
            <ClockPomoPanel pomoFocusMin={pomoFocusMin} pomoBreakMin={pomoBreakMin} pomoSeconds={pomoSeconds} pomoTotal={pomoTotal} pomoRunning={pomoRunning} pomoMode={pomoMode} pomoSetup={pomoSetup} analogAngles={analogAngles} clockTime={clockTime} clockSeconds={clockSeconds} dateSolar={dateSolar} dateLunar={dateLunar} pomoStart={pomoStart} pomoPause={pomoPause} pomoReset={pomoReset} pomoSaveSettings={(f,b) => pomoSaveSettings(f,b)} setPomoSetup={setPomoSetup} />
            <NotesPanel activeNote={activeNote} noteStatus={noteStatus} />
            <TodosPanel todos={activeTasks} doneCount={doneCount} totalCount={activeTaskTotal} sortMode={sortMode} cycleSort={cycleSort} tasksMap={tasksMap} activeList={activeList} setActiveList={setActiveList} isDemo={isDemo} connected={connected} setTasksMap={setTasksMap} setNoteStatus={setNoteStatus} activeNotePath={activeNote?.path ?? ""} />
          </>
        ) : null}

        {/* Tab 圆点指示器 (仅竖屏) */}
        {effectiveLayout === "portrait" && (
          <div className="embla-dots">
            {PANEL_ORDER.map((key) => (
              <button
                key={key}
                className={`embla-dot ${mobilePanel === key ? "active" : ""}`}
                onClick={() => scrollToPanel(key)}
                aria-label={PANEL_LABELS[key]}
              />
            ))}
          </div>
        )}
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

      {/* Pomo Setup Modal */}
      {pomoSetup && (
        <div className="pomo-modal-overlay" onClick={() => setPomoSetup(false)}>
          <div className="pomo-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pomo-modal-title">番茄钟设置</div>
            <div className="pomo-modal-row">
              <label>专注时长</label>
              <input type="number" className="pomo-setup-input" min="1" max="120" defaultValue={pomoFocusMin} id="pomo-focus-input" />
              <span>分钟</span>
            </div>
            <div className="pomo-modal-row">
              <label>休息时长</label>
              <input type="number" className="pomo-setup-input" min="1" max="60" defaultValue={pomoBreakMin} id="pomo-break-input" />
              <span>分钟</span>
            </div>
            <div className="pomo-modal-actions">
              <button className="btn" onClick={() => setPomoSetup(false)}>取消</button>
              <button className="btn accent" onClick={() => {
                const focusEl = document.getElementById("pomo-focus-input") as HTMLInputElement;
                const breakEl = document.getElementById("pomo-break-input") as HTMLInputElement;
                const focusVal = parseInt(focusEl?.value || String(POMO_FOCUS_DEFAULT), 10);
                const breakVal = parseInt(breakEl?.value || String(POMO_BREAK_DEFAULT), 10);
                pomoSaveSettings(isNaN(focusVal) || focusVal < 1 ? POMO_FOCUS_DEFAULT : focusVal, isNaN(breakVal) || breakVal < 1 ? POMO_BREAK_DEFAULT : breakVal);
              }}>保存</button>
            </div>
          </div>
        </div>
      )}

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
            <input type="radio" name="layout" checked={layoutMode === "portrait"} onChange={() => setLayout("portrait")} />
            竖屏模式
          </label>
          <label>
            <input type="radio" name="layout" checked={layoutMode === "landscape"} onChange={() => setLayout("landscape")} />
            横屏模式
          </label>
        </div>
      )}
    </div>
  );
}

// ---- Sub-components (extracted from DashboardPage inline JSX) ----

function ClockPomoPanel(props: {
  pomoFocusMin: number; pomoBreakMin: number;
  pomoSeconds: number; pomoTotal: number;
  pomoRunning: boolean; pomoMode: "focus" | "break"; pomoSetup: boolean;
  analogAngles: { h: number; m: number; s: number };
  clockTime: string; clockSeconds: string; dateSolar: string; dateLunar: string;
  pomoStart: () => void; pomoPause: () => void; pomoReset: () => void;
  pomoSaveSettings: (f: number, b: number) => void;
  setPomoSetup: (v: boolean) => void;
}) {
  const handPos = (angle: number, len: number) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    return { x: 32 + len * Math.cos(rad), y: 32 + len * Math.sin(rad) };
  };
  const hh = handPos(props.analogAngles.h, 16);
  const mh = handPos(props.analogAngles.m, 22);
  const sh = handPos(props.analogAngles.s, 24);

  return (
    <div className="col-left panel-clock">
      <div className="card clock-card">
        <div className="clock-inner">
          <svg width="46" height="46" viewBox="0 0 64 64" className="analog-svg">
            <circle cx="32" cy="32" r="27" fill="none" stroke="#e2e4e9" strokeWidth="3" />
            <line x1="32" y1="32" x2={hh.x} y2={hh.y} stroke="#2e3338" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="32" y1="32" x2={mh.x} y2={mh.y} stroke="#7c8391" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="32" y1="32" x2={sh.x} y2={sh.y} stroke="#ef4444" strokeWidth="0.8" strokeLinecap="round" />
            <circle cx="32" cy="32" r="2" fill="#6c6cf0" />
          </svg>
          <div className="clock-digital-wrap">
            <span className="clock-digital">{props.clockTime}<span className="clock-seconds">:{props.clockSeconds}</span></span>
            <span className="clock-date">{props.dateSolar}</span>
            <span className="clock-lunar">{props.dateLunar}</span>
          </div>
        </div>
      </div>
      <div className="card pomo-card">
        <div className="pomo-body">
          <svg width="46" height="46" viewBox="0 0 72 72" className="pomo-svg" role="img" aria-label={`番茄钟 ${formatPomo(props.pomoSeconds)}`}>
            <circle cx="36" cy="36" r="27" fill="none" stroke="#e2e4e9" strokeWidth="5" />
            <circle cx="36" cy="36" r="27" fill="none" stroke={props.pomoMode === "focus" ? "#ef4444" : "#22c55e"} strokeWidth="5"
              strokeDasharray="169.6"
              strokeDashoffset={169.6 * (1 - props.pomoSeconds / props.pomoTotal)}
              strokeLinecap="round" transform="rotate(-90 36 36)" />
          </svg>
          <span className="pomo-timer">{formatPomo(props.pomoSeconds)}</span>
        </div>
        <div className="pomo-info">
          <span className="pomo-mode-tag">{props.pomoMode === "focus" ? "专注" : "休息"}</span>
          <span className="pomo-duration">{props.pomoMode === "focus" ? props.pomoFocusMin : props.pomoBreakMin} 分钟</span>
        </div>
        <div className="pomo-actions">
          {props.pomoRunning ? (
            <button className="pomo-btn" onClick={props.pomoPause} aria-label="暂停">
              <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
            </button>
          ) : (
            <button className="pomo-btn accent" onClick={props.pomoStart} aria-label="开始">
              <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>
            </button>
          )}
          <button className="pomo-btn" onClick={props.pomoReset} aria-label="重置">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
          </button>
          <button className="pomo-btn" onClick={() => { if (!props.pomoRunning) props.setPomoSetup(true); }} aria-label="设置">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

function NotesPanel({ activeNote, noteStatus }: { activeNote: ActiveNote | null; noteStatus: "idle" | "loading" | "error" }) {
  return (
    <div className="card kanban-card panel-notes">
      <div className="card-scroll">
        <div className="note-view">
          {noteStatus === "loading" ? (
            <div className="task-empty">????????...</div>
          ) : noteStatus === "error" ? (
            <div className="task-empty">????????</div>
          ) : !activeNote || activeNote.blocks.length === 0 ? (
            <div className="task-empty">?? Obsidian ????...</div>
          ) : (
            activeNote.blocks.map((b: NoteBlock, i: number) => {
              if (b.type === "h1") return <h2 key={i} className="note-h1" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "h2") return <h3 key={i} className="note-h2" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "h3") return <h4 key={i} className="note-h3" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "h4") return <h5 key={i} className="note-h4" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "h5") return <h6 key={i} className="note-h5" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "h6") return <h6 key={i} className="note-h6" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "li") return <div key={i} className="note-li" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "oli") return <div key={i} className="note-oli" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "quote") return <blockquote key={i} className="note-quote" dangerouslySetInnerHTML={{ __html: b.value }} />;
              if (b.type === "table") return (
                <table key={i} className="note-table">
                  {b.tableHeader && b.tableHeader.length > 0 && (
                    <thead>
                      <tr>
                        {b.tableHeader.map((cell: string, ci: number) => (
                          <th key={ci} style={b.tableAligns?.[ci] && b.tableAligns[ci] !== "left" ? { textAlign: b.tableAligns[ci] } : undefined}>{cell}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {b.tableRows?.map((row: string[], ri: number) => (
                      <tr key={ri}>
                        {row.map((cell: string, ci: number) => (
                          <td key={ci} style={b.tableAligns?.[ci] && b.tableAligns[ci] !== "left" ? { textAlign: b.tableAligns[ci] } : undefined}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
              if (b.type === "code") return <pre key={i} className="note-code"><code>{(b.lines || []).join("\n")}</code></pre>;
              if (b.type === "hr") return <hr key={i} className="note-hr" />;
              return <div key={i} className="note-text" dangerouslySetInnerHTML={{ __html: b.value }} />;
            })
          )}
        </div>
      </div>
    </div>
  );
}

function TodosPanel(props: {
  todos: TaskItem[];
  doneCount: number;
  totalCount: number;
  sortMode: string;
  cycleSort: () => void;
  tasksMap: Map<string, TaskItem[]>;
  activeList: string;
  setActiveList: (v: string) => void;
  isDemo: boolean;
  connected: boolean;
  setTasksMap: React.Dispatch<React.SetStateAction<Map<string, TaskItem[]>>>;
  setNoteStatus: React.Dispatch<React.SetStateAction<"idle" | "loading" | "error">>;
  activeNotePath: string;
}) {
  const sorted = () => {
    const list = props.todos;
    if (props.sortMode === "default") return list;
    if (props.sortMode === "priority") {
      const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
      return [...list].sort((a, b) => (order[a.priority] ?? 1) - (order[b.priority] ?? 1));
    }
    if (props.sortMode === "due") {
      return [...list].sort((a, b) => {
        if (!a.due && !b.due) return 0;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      });
    }
    return list;
  };

  const toggleTask = (task: TaskItem) => {
    if (!props.isDemo && props.connected) {
      wsSend({
        type: "kanban:task-update",
        payload: {
          listName: props.activeList,
          taskId: task.id,
          done: !task.done,
          completedAt: new Date().toISOString().slice(0, 10),
        },
      });
    }
    props.setTasksMap((prev) => {
      const next = new Map(prev);
      next.set(props.activeList, toggleTaskInTree(next.get(props.activeList) || [], task.id));
      return next;
    });
  };

  const openRef = (path: string) => {
    const normalizedPath = normalizeNotePath(path);
    if (!normalizedPath) return;
    if (normalizeNotePath(props.activeNotePath) === normalizedPath) return;
    if (props.isDemo) return;
    if (!props.connected) {
      props.setNoteStatus("error");
      return;
    }
    props.setNoteStatus("loading");
    if (typeof window !== "undefined" && window.matchMedia("(orientation: portrait)").matches) {
      document.dispatchEvent(new CustomEvent("sideloom:panel-switch", { detail: { panel: "notes" } }));
    }
    wsSend({
      type: "note:request",
      payload: { path: normalizedPath },
    });
  };

  return (
    <div className="card todo-card panel-todos">
      <div className="card-header">
        <span className="card-title">待办清单</span>
        <span className="card-badge">{props.totalCount ? `${props.doneCount}/${props.totalCount}` : "0"}</span>
        <button className="btn todo-sort-btn" onClick={props.cycleSort} style={{ marginLeft: 6 }} aria-label="切换排序">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="12" height="12"><line x1="4" y1="6" x2="16" y2="6"/><line x1="4" y1="12" x2="12" y2="12"/><line x1="4" y1="18" x2="8" y2="18"/></svg>
        </button>
      </div>
      {props.tasksMap.size > 1 && (
        <div className="todo-tabs">
          {Array.from(props.tasksMap.keys()).map((name) => (
            <button key={name} className={`todo-tab ${name === props.activeList ? "active" : ""}`} onClick={() => props.setActiveList(name)}>{name}</button>
          ))}
        </div>
      )}
      <div className="card-scroll">
        {props.todos.length === 0 ? (
          <div className="task-empty">等待 Obsidian 推送待办清单</div>
        ) : (
          sorted().map((task) => <TaskRow key={task.id} task={task} onToggle={toggleTask} onOpenRef={openRef} activeNotePath={props.activeNotePath} />)
        )}
      </div>
    </div>
  );
}

function TaskRow({ task, onToggle, onOpenRef, activeNotePath, isChild = false }: { task: TaskItem; onToggle: (task: TaskItem) => void; onOpenRef: (path: string) => void; activeNotePath: string; isChild?: boolean }) {
  const display = getTaskDisplay(task.label);
  const childDone = task.children.filter((child) => child.done).length;
  const childTotal = task.children.length;

  return (
    <div className={`task-node ${isChild ? "subtask-node" : ""}`}>
      <div
        className={`task-item ${task.done ? "done" : ""} ${isChild ? "subtask" : ""}`}
        role="button"
        tabIndex={0}
        aria-label={`${task.done ? "已完成" : "未完成"} ${display.text}`}
        onClick={(e) => { e.stopPropagation(); onToggle(task); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onToggle(task); } }}
      >
        <div className="task-check" aria-hidden="true">{task.done ? "✓" : ""}</div>
        <div className="task-body">
          <span className="task-label">{display.text}</span>
          {display.refs.length > 0 && (
            <div className="task-refs">
              {display.refs.map((ref) => (
                <button
                  type="button"
                  className={`task-ref ${normalizeNotePath(activeNotePath) === normalizeNotePath(ref.path) ? "active" : ""}`}
                  key={ref.path}
                  onClick={(e) => { e.stopPropagation(); e.preventDefault(); onOpenRef(ref.path); }}
                >
                  {ref.title}
                </button>
              ))}
            </div>
          )}
          <div className="task-meta">
            <span className={`task-priority ${task.priority}`}>{PRIO_LABEL[task.priority]}</span>
            {task.due && <span className="task-due">{task.due}</span>}
            {!isChild && childTotal > 0 && <span className="task-progress">{childDone}/{childTotal}</span>}
          </div>
        </div>
      </div>
      {!isChild && task.children.length > 0 && (
        <div className="subtask-list">
          {task.children.map((child) => <TaskRow key={child.id} task={child} onToggle={onToggle} onOpenRef={onOpenRef} activeNotePath={activeNotePath} isChild />)}
        </div>
      )}
    </div>
  );
}

function countTasks(tasks: TaskItem[]): number {
  return tasks.reduce((sum, task) => sum + 1 + countTasks(task.children), 0);
}

function countDoneTasks(tasks: TaskItem[]): number {
  return tasks.reduce((sum, task) => sum + (task.done ? 1 : 0) + countDoneTasks(task.children), 0);
}

function toggleTaskInTree(tasks: TaskItem[], taskId: string): TaskItem[] {
  return tasks.map((task) => {
    if (task.id === taskId) return { ...task, done: !task.done };
    if (task.children.length === 0) return task;
    return { ...task, children: toggleTaskInTree(task.children, taskId) };
  });
}

function getTaskDisplay(label: string): { text: string; refs: { title: string; path: string }[] } {
  const refs: { title: string; path: string }[] = [];
  const text = label
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, rawPath: string, alias?: string) => {
      const path = rawPath.trim();
      const title = (alias || path.split("/").pop() || path).replace(/\.md$/i, "").trim();
      refs.push({ title, path });
      return "";
    })
    .replace(/\s{2,}/g, " ")
    .trim();
  return { text: text || label, refs };
}

function normalizeNotePath(path: string): string {
  return String(path || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\.md$/i, "");
}

