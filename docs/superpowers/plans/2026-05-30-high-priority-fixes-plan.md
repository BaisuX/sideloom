# Sideloom 高优先级问题改造实施计划

> **状态：已完成（2026-06-04 复核）**

| Task | 内容 | 状态 |
|------|------|------|
| 1 | Core 静默异常日志 | ✅ 完成 |
| 2 | Plugin 静默异常日志 | ✅ 完成 |
| 3 | Display 静默异常日志 | ✅ 完成 |
| 4 | Display 自动重连 + 过期数据标记 | ✅ 完成 |
| 5 | Display 响应式布局 | ⚠️ 完成（实现方式不同：用 embla carousel 替代 mobile-tab-bar） |
| 6 | 删除确认弹窗 | ✅ 完成 |
| 7 | 插件键盘导航 | ✅ 完成 |
| 8 | 配对码防暴力破解 | ✅ 完成 |

> **备注**：Task 5 实际使用了 embla carousel（swipeable slides + dot indicators）而非计划中的 mobile-tab-bar / panel-hidden 方案。`.mobile-tab-bar` CSS 为死代码。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 修复 6 项高优先级问题：静默异常日志、Display 自动重连、响应式布局、删除确认弹窗、键盘导航、配对码防暴力破解。

**Architecture:** 改动覆盖三个模块（Core/Plugin/Display）。Tasks 1-3 和 8 相互独立可并行；Tasks 4-5 依赖 Task 3 的 hook 改动；Tasks 6-7 顺序执行（6 先建 Modal，7 引用它）。

**Tech Stack:** TypeScript, Node.js (ws), Obsidian API, React 19 + Vite, CSS

---

### Task 1: Core 端静默异常日志

**Files:**
- Modify: `core/src/ws-hub.ts:54-55,77`
- Modify: `core/src/index.ts:82`
- Modify: `core/src/store.ts:25-26`
- Modify: `core/src/config.ts:28-29`

- [x] **Step 1: 修改 ws-hub.ts — JSON 解析和 WS error 日志**

将 `core/src/ws-hub.ts` 第 54-55 行改为：

```typescript
      } catch (e) {
        console.error("[Core] WS: 消息 JSON 解析失败", e);
        return;
      }
```

将第 77 行的空 error handler 改为：

```typescript
    ws.on("error", (err) => {
      console.error("[Core] WS: 连接错误", err.message);
    });
```

- [x] **Step 2: 修改 index.ts — POST body parse 日志**

在 `core/src/index.ts` 第 82 行后插入一行日志：

```typescript
    } catch (e) {
      console.error("[Core] HTTP: POST /api/clients/pair JSON 解析失败", e);
      json(res, 400, { error: "Invalid JSON" });
```

- [x] **Step 3: 修改 store.ts — 损坏文件日志**

将 `core/src/store.ts` 第 25-26 行改为：

```typescript
    } catch (e) {
      console.error("[Core] Store: clients.json 文件损坏，使用新存储", e);
      // corrupted, return fresh
```

- [x] **Step 4: 修改 config.ts — 损坏配置日志**

将 `core/src/config.ts` 第 28-29 行改为：

```typescript
    } catch (e) {
      console.error("[Core] Config: config.json 文件损坏，使用默认配置", e);
      // corrupted config, use defaults
```

- [x] **Step 5: 验证 Core 编译**

```bash
cd core && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 6: 提交**

```bash
git add core/src/ws-hub.ts core/src/index.ts core/src/store.ts core/src/config.ts
git commit -m "fix(core): add error logging to all empty catch blocks"
```

---

### Task 2: Plugin 端静默异常日志

**Files:**
- Modify: `plugin/src/main.ts:122,130,146`
- Modify: `plugin/src/view.ts:183,239,587`

- [x] **Step 1: 修改 main.ts — 连接/注册错误日志**

将 `plugin/src/main.ts` 第 122 行改为：

```typescript
    } catch (e) {
      console.error("[Sideloom] Plugin: 连接 Core 失败", e);
      new Notice("Sideloom: 无法连接 Core，请确认 Core 已启动");
```

第 130 行改为：

```typescript
    } catch (e) {
      console.error("[Sideloom] Plugin: WebSocket 连接异常", e);
      new Notice("Sideloom: WebSocket 连接失败");
```

第 146-148 行的空 catch 改为：

```typescript
      } catch (e) {
        console.error("[Sideloom] Plugin: 消息 JSON 解析失败", e);
```

- [x] **Step 2: 修改 view.ts — 文件读写错误日志**

将 `plugin/src/view.ts` 第 183 行改为：

```typescript
    } catch (e) {
      console.error("[Sideloom] View: 读取任务文件失败", e);
```

第 239 行（archive 读取失败）改为：

```typescript
    } catch (e) {
      console.error("[Sideloom] View: 读取归档文件失败", e);
```

第 587 行（template 读取失败）改为：

```typescript
      } catch (e) {
        console.error("[Sideloom] View: 读取模板文件失败", e);
```

- [x] **Step 3: 验证 Plugin 编译**

```bash
cd plugin && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 4: 提交**

```bash
git add plugin/src/main.ts plugin/src/view.ts
git commit -m "fix(plugin): add error logging to all empty catch blocks"
```

---

### Task 3: Display 端静默异常日志

**Files:**
- Modify: `display/src/hooks/useWebSocket.ts:20,28`
- Modify: `display/src/pages/PairingPage.tsx:32`
- Modify: `display/src/utils/store.ts:4-5`

- [x] **Step 1: 修改 useWebSocket.ts — WS 连接和消息解析日志**

将 `display/src/hooks/useWebSocket.ts` 第 20 行改为：

```typescript
  } catch (e) {
    console.error("[Display] WS: 连接失败", e);
    notify({ type: "error" });
```

第 28 行改为：

```typescript
    try { notify({ type: "message", data: JSON.parse(e.data) }); } catch (e) { console.error("[Display] WS: 消息 JSON 解析失败", e); }
```

- [x] **Step 2: 修改 PairingPage.tsx — 自动检测日志**

将 `display/src/pages/PairingPage.tsx` 第 32 行改为：

```typescript
      } catch (e) { console.error("[Display] Pairing: 自动检测 Core 失败", e); }
```

- [x] **Step 3: 修改 store.ts — localStorage 读取日志**

将 `display/src/utils/store.ts` 第 4-5 行改为：

```typescript
  } catch (e) {
    console.error("[Display] Store: localStorage 读取失败", e);
    return {};
```

- [x] **Step 4: 验证 Display 编译**

```bash
cd display && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 5: 提交**

```bash
git add display/src/hooks/useWebSocket.ts display/src/pages/PairingPage.tsx display/src/utils/store.ts
git commit -m "fix(display): add error logging to all empty catch blocks"
```

---

### Task 4: Display 端自动重连 + 过期数据标记

**Files:**
- Modify: `display/src/hooks/useWebSocket.ts` (重大改动)
- Modify: `display/src/pages/DashboardPage.tsx`
- Modify: `display/src/pages/DashboardPage.css`

- [x] **Step 1: 重写 useWebSocket.ts**

用以下完整代码替换 `display/src/hooks/useWebSocket.ts`：

```typescript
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
```

- [x] **Step 2: 更新 DashboardPage.tsx 使用新 hook 返回值**

修改 `display/src/pages/DashboardPage.tsx` 第 19 行：

```typescript
  const { connected, onMessage, retryIn, isStale } = useWebSocket(isDemo ? null : wsUrl);
```

修改状态栏 JSX（第 20-28 行区域），替换为：

```tsx
      <div className="status-bar">
        <div className="status-left">
          <span className={`status-dot ${connected || isDemo ? "on" : retryIn !== null ? "reconnecting" : "off"}`} />
          <span className="status-text">
            {isDemo ? "演示模式" : connected ? "已连接" : retryIn !== null ? `重连中 (${retryIn}s)` : "未连接 · 数据可能过期"}
          </span>
        </div>
        <span className="status-time">{clockTime}</span>
      </div>
```

在 `<div className="dashboard">` 内部末尾（`{toast && ...}` 之前）添加过期数据遮罩：

```tsx
      {isStale && !isDemo && (
        <div className="stale-overlay">
          <div className="stale-overlay-text">数据可能不是最新 · 正在重连...</div>
        </div>
      )}
```

- [x] **Step 3: 添加 CSS 样式**

在 `display/src/pages/DashboardPage.css` 末尾添加：

```css
/* ---- Reconnecting ---- */
.status-dot.reconnecting {
  background: var(--orange);
  animation: pulse-dot 1s ease-in-out infinite;
}
@keyframes pulse-dot {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

/* ---- Stale Overlay ---- */
.stale-overlay {
  position: absolute; inset: 0; z-index: 50;
  background: rgba(0,0,0,0.3);
  display: flex; align-items: center; justify-content: center;
  animation: fadeIn 0.4s ease;
}
.stale-overlay-text {
  background: var(--bg-primary); color: var(--text-normal);
  padding: 10px 24px; border-radius: var(--radius-m);
  font-size: 13px; font-weight: 500;
}
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
```

- [x] **Step 4: 验证编译**

```bash
cd display && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 5: 提交**

```bash
git add display/src/hooks/useWebSocket.ts display/src/pages/DashboardPage.tsx display/src/pages/DashboardPage.css
git commit -m "feat(display): add exponential backoff reconnection and stale data overlay"
```

---

### Task 5: Display 端响应式布局（Tab + 堆叠双模式）

**Files:**
- Modify: `display/src/pages/DashboardPage.tsx`
- Modify: `display/src/pages/DashboardPage.css`

- [x] **Step 1: 添加布局模式状态和设置选项**

在 `display/src/pages/DashboardPage.tsx` 中，在现有 `themeMode` 状态之后添加：

```typescript
  const [layoutMode, setLayoutMode] = useState<"tab" | "stack">(() => {
    return (getStore().layoutMode as "tab" | "stack") || "tab";
  });
```

在 `setTheme` 函数之后添加 `setLayout` 函数：

```typescript
  function setLayout(mode: "tab" | "stack") {
    setLayoutMode(mode);
    setStore({ ...getStore(), layoutMode: mode });
    showToast(mode === "tab" ? "布局: Tab 切换" : "布局: 垂直堆叠");
  }
```

- [x] **Step 2: 添加移动端 Tab 面板状态**

在现有 `activeTab` 状态后添加：

```typescript
  const [mobilePanel, setMobilePanel] = useState<"clock" | "notes" | "todos">("clock");
```

- [x] **Step 3: 重构 JSX — main-grid 区域**

将 `<div className="main-grid">` 及其全部内容替换为以下完整结构：

```tsx
      <div className={`main-grid layout-${layoutMode}`}>
        {/* Mobile Tab Bar */}
        <div className="mobile-tab-bar">
          <button className={`mobile-tab ${mobilePanel === "clock" ? "active" : ""}`} onClick={() => setMobilePanel("clock")}>⏰ 时间</button>
          <button className={`mobile-tab ${mobilePanel === "notes" ? "active" : ""}`} onClick={() => setMobilePanel("notes")}>📝 笔记</button>
          <button className={`mobile-tab ${mobilePanel === "todos" ? "active" : ""}`} onClick={() => setMobilePanel("todos")}>📋 待办</button>
        </div>

        {/* Panel: Clock + Pomodoro */}
        <div className={`col-left panel-clock ${layoutMode === "tab" && mobilePanel !== "clock" ? "panel-hidden" : ""}`}>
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
              <svg width="54" height="54" viewBox="0 0 72 72" className="pomo-svg">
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
              <button className="btn" onClick={pomoReset} style={{ fontSize: 9 }}>重置</button>
            </div>
          </div>
        </div>

        {/* Panel: Notes + Sync Tasks */}
        <div className={`card kanban-card panel-notes ${layoutMode === "tab" && mobilePanel !== "notes" ? "panel-hidden" : ""}`}>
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
        <div className={`card todo-card panel-todos ${layoutMode === "tab" && mobilePanel !== "todos" ? "panel-hidden" : ""}`}>
          <div className="card-header">
            <span className="card-title">待办清单</span>
            <span className="card-badge">{tasks.length ? `${doneCount}/${tasks.length}` : "0"}</span>
          </div>
          <div className="card-scroll">
            {tasks.length === 0 ? (
              <div className="task-empty">等待 Obsidian 推送待办清单…</div>
            ) : (
              tasks.map((t) => <TaskRow key={t.id} task={t} />)
            )}
          </div>
        </div>
      </div>
```

- [x] **Step 4: 在设置菜单中添加布局模式选项**

在 `showSettings` 的 JSX 中，在主题 radio 组之后（`</label>` 末尾之后）添加：

```tsx
          <div className="menu-title" style={{ marginTop: 12 }}>布局模式</div>
          <label>
            <input type="radio" name="layout" checked={layoutMode === "tab"} onChange={() => setLayout("tab")} />
            Tab 切换
          </label>
          <label>
            <input type="radio" name="layout" checked={layoutMode === "stack"} onChange={() => setLayout("stack")} />
            垂直堆叠
          </label>
```

- [x] **Step 5: 添加响应式 CSS**

替换 `display/src/pages/DashboardPage.css` 文件末尾的现有响应式部分，添加：

```css
/* ---- Mobile Tab Bar ---- */
.mobile-tab-bar {
  display: none;
  gap: 4px; padding: 0 18px 4px; flex-shrink: 0;
}
.mobile-tab {
  flex: 1; padding: 6px 4px; font-size: 11px; font-weight: 500;
  color: var(--text-muted); cursor: pointer; border: none;
  border-bottom: 2px solid transparent; background: none; font-family: inherit;
  transition: color 0.15s, border-color 0.15s;
}
.mobile-tab.active { color: var(--accent); border-bottom-color: var(--accent); }

/* ---- Panel Visibility (Tab mode) ---- */
.panel-hidden { display: none !important; }

/* ---- Responsive ---- */
@media (max-width: 768px) {
  .main-grid.layout-tab {
    grid-template-columns: 1fr !important;
  }
  .main-grid.layout-tab .col-left { gap: 8px; }
  .main-grid.layout-stack {
    grid-template-columns: 1fr !important;
    overflow-y: auto;
  }
  .mobile-tab-bar { display: flex; }
  .status-bar { padding: 6px 12px 4px; }
  .main-grid { padding: 4px 12px 6px; gap: 6px; }
  .dock-row { padding: 4px 12px 6px; gap: 8px; }
  .dock-btn { width: 38px; height: 38px; }
  .dock-btn svg { width: 18px; height: 18px; }
  .clock-digital { font-size: 28px; }
  .card { padding: 10px 12px; }
  .card-title { font-size: 11px; }
  .task-label { font-size: 13px; }
  .task-meta { font-size: 10px; }
  .note-view { font-size: 13px; }
  .note-h3 { font-size: 14px; }
  .note-li { font-size: 12px; }
  .settings-menu { right: 8px; bottom: 48px; }
}
```

- [x] **Step 6: 验证编译**

```bash
cd display && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 7: 提交**

```bash
git add display/src/pages/DashboardPage.tsx display/src/pages/DashboardPage.css
git commit -m "feat(display): add responsive layout with tab and stack modes"
```

---

### Task 6: 删除确认弹窗

**Files:**
- Modify: `plugin/src/view.ts`
- Modify: `plugin/styles.css`

- [x] **Step 1: 添加 ConfirmDeleteModal 类**

在 `plugin/src/view.ts` 文件末尾（`NewListModal` 类之后）添加：

```typescript
class ConfirmDeleteModal extends Modal {
  private onConfirm: () => void;

  constructor(app: any, onConfirm: () => void) {
    super(app);
    this.onConfirm = onConfirm;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("sl-confirm-modal");
    contentEl.createEl("h3", { text: "Sideloom" });
    contentEl.createEl("p", { text: "确定要删除此待办事项吗？" });
    contentEl.createEl("p", { text: "此操作不可撤销", cls: "sl-confirm-hint" });

    const btnRow = contentEl.createDiv({ cls: "sl-confirm-btns" });
    
    const cancelBtn = btnRow.createEl("button", { text: "取消", cls: "sl-confirm-cancel" });
    cancelBtn.addEventListener("click", () => this.close());

    const confirmBtn = btnRow.createEl("button", { text: "确认删除", cls: "sl-confirm-delete" });
    confirmBtn.addEventListener("click", () => {
      this.onConfirm();
      this.close();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}
```

- [x] **Step 2: 修改删除调用点**

在 `attachTaskListeners()` 方法中（`plugin/src/view.ts`），将删除按钮的 click 处理从直接调用 `this.deleteTask(id)` 改为弹窗确认：

```typescript
    this.contentEl.querySelectorAll(".sl-task-delete").forEach((del) => {
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (del as HTMLElement).dataset.delete;
        if (id) new ConfirmDeleteModal(this.app, () => this.deleteTask(id)).open();
      });
    });
```

- [x] **Step 3: 添加弹窗样式**

在 `plugin/styles.css` 末尾添加：

```css
/* ---- Confirm Delete Modal ---- */
.sl-confirm-modal h3 {
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 600;
}
.sl-confirm-modal p {
  font-size: 14px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.sl-confirm-modal .sl-confirm-hint {
  font-size: 12px;
  color: var(--text-faint);
  margin-bottom: 16px;
}
.sl-confirm-modal .sl-confirm-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.sl-confirm-modal .sl-confirm-cancel {
  background: var(--background-modifier-border);
  color: var(--text-muted);
  border: none;
  border-radius: var(--radius-s);
  padding: 6px 16px;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
}
.sl-confirm-modal .sl-confirm-delete {
  background: #e5534b;
  color: #fff;
  border: none;
  border-radius: var(--radius-s);
  padding: 6px 16px;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
}
.sl-confirm-modal .sl-confirm-delete:hover {
  background: #d9443c;
}
```

- [x] **Step 4: 验证编译**

```bash
cd plugin && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 5: 提交**

```bash
git add plugin/src/view.ts plugin/styles.css
git commit -m "feat(plugin): add delete confirmation modal"
```

---

### Task 7: 插件键盘导航

**Files:**
- Modify: `plugin/src/view.ts`
- Modify: `plugin/styles.css`

- [x] **Step 1: 添加 ARIA 属性和 tabindex 到任务列表项**

修改 `plugin/src/view.ts` 中 `renderTaskItems()` 方法（约第 418-438 行），在每个 `<li>` 上添加 `tabindex="0"`、`role="listitem"` 和 `aria-label`：

```typescript
  private renderTaskItems(): string {
    const filtered = this.getFilteredTasks();
    if (filtered.length === 0) {
      return '<li class="sl-task-empty">暂无待办事项</li>';
    }
    return filtered
      .map(
        (t) => `
        <li class="sl-task-item${t.done ? " done" : ""}" data-id="${t.id}" tabindex="0" role="listitem" aria-label="${this.escapeHtml(t.label)}">
          <span class="sl-task-checkbox">✓</span>
          <span class="sl-task-label">${this.escapeHtml(t.label)}</span>
          <span class="sl-task-meta">
            <span class="sl-task-due">${t.due}</span>
            <span class="sl-task-priority ${t.priority}">${this.priorityLabel(t.priority)}</span>
          </span>
          <span class="sl-task-edit" data-edit="${t.id}" title="编辑">✎</span>
          <span class="sl-task-delete" data-delete="${t.id}" title="删除">✕</span>
        </li>`
      )
      .join("");
  }
```

- [x] **Step 2: 添加 ARIA 属性到筛选按钮组**

修改 `buildHTML()` 中筛选栏 HTML（约第 385-393 行），在容器和按钮上添加 ARIA 属性：

```typescript
          <div class="sl-filter-bar" role="tablist" aria-label="任务筛选">
            <button class="sl-filter-btn${this.activeFilter === "all" ? " active" : ""}" data-filter="all" role="tab" aria-selected="${this.activeFilter === "all"}">全部 ${counts.all}</button>
            <button class="sl-filter-btn${this.activeFilter === "undone" ? " active" : ""}" data-filter="undone" role="tab" aria-selected="${this.activeFilter === "undone"}">未完成 ${counts.undone}</button>
            <button class="sl-filter-btn${this.activeFilter === "today" ? " active" : ""}" data-filter="today" role="tab" aria-selected="${this.activeFilter === "today"}">今天 ${counts.today}</button>
            <button class="sl-filter-btn${this.activeFilter === "tomorrow" ? " active" : ""}" data-filter="tomorrow" role="tab" aria-selected="${this.activeFilter === "tomorrow"}">明天 ${counts.tomorrow}</button>
            <button class="sl-filter-btn${this.activeFilter === "week" ? " active" : ""}" data-filter="week" role="tab" aria-selected="${this.activeFilter === "week"}">最近7天 ${counts.week}</button>
            <span class="sl-filter-sep"></span>
            <button class="sl-sort-btn" id="sl-sort-btn" title="切换排序">排序: ${sortLabel[this.activeSort]} ↕</button>
          </div>
```

在 `refreshFilterBar()` 方法中也同步更新 `aria-selected`：

```typescript
  private refreshFilterBar() {
    const bar = this.contentEl.querySelector(".sl-filter-bar");
    if (!bar) return;
    const counts = this.getFilterCounts();
    bar.querySelectorAll(".sl-filter-btn").forEach((btn) => {
      const filter = (btn as HTMLElement).dataset.filter as FilterKey;
      btn.textContent = `${this.filterLabel(filter)} ${counts[filter]}`;
      (btn as HTMLElement).setAttribute("aria-selected", String(filter === this.activeFilter));
    });
  }
```

- [x] **Step 3: 添加键盘事件处理**

修改 `attachTaskListeners()` 方法（约第 710-737 行），添加 keydown 事件处理：

```typescript
  private attachTaskListeners() {
    this.contentEl.querySelectorAll(".sl-task-item").forEach((item) => {
      const el = item as HTMLElement;
      
      el.addEventListener("click", (e) => {
        const target = e.target as HTMLElement;
        if (target.closest(".sl-task-delete") || target.closest(".sl-task-edit")) return;
        const id = el.dataset.id;
        if (id) {
          el.classList.toggle("done");
          this.toggleTask(id);
        }
      });

      el.addEventListener("keydown", (e: KeyboardEvent) => {
        const id = el.dataset.id;
        if (!id) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          el.classList.toggle("done");
          this.toggleTask(id);
        } else if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          new ConfirmDeleteModal(this.app, () => this.deleteTask(id)).open();
        }
      });
    });

    this.contentEl.querySelectorAll(".sl-task-edit").forEach((edit) => {
      edit.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (edit as HTMLElement).dataset.edit;
        if (id) this.startEditTask(id);
      });
    });

    this.contentEl.querySelectorAll(".sl-task-delete").forEach((del) => {
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (del as HTMLElement).dataset.delete;
        if (id) new ConfirmDeleteModal(this.app, () => this.deleteTask(id)).open();
      });
    });

    // Keyboard navigation for filter tabs
    const filterBar = this.contentEl.querySelector(".sl-filter-bar");
    filterBar?.addEventListener("keydown", (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (!target.classList.contains("sl-filter-btn")) return;
      const btns = Array.from(filterBar.querySelectorAll(".sl-filter-btn")) as HTMLElement[];
      const idx = btns.indexOf(target);

      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = e.key === "ArrowRight" ? (idx + 1) % btns.length : (idx - 1 + btns.length) % btns.length;
        btns[next].focus();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        target.click();
      }
    });
  }
```

- [x] **Step 4: 添加 focus-visible 样式**

在 `plugin/styles.css` 末尾添加：

```css
/* ---- Keyboard Focus ---- */
.sideloom-dashboard .sl-task-item:focus-visible {
  outline: 2px solid var(--interactive-accent);
  outline-offset: -2px;
  border-radius: var(--radius-s);
}
.sideloom-dashboard .sl-filter-btn:focus-visible {
  outline: 2px solid var(--interactive-accent);
  outline-offset: 2px;
}
.sideloom-dashboard .sl-action-btn:focus-visible {
  outline: 2px solid var(--interactive-accent);
  outline-offset: 2px;
}
```

- [x] **Step 5: 验证编译**

```bash
cd plugin && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 6: 提交**

```bash
git add plugin/src/view.ts plugin/styles.css
git commit -m "feat(plugin): add keyboard navigation and ARIA attributes"
```

---

### Task 8: 配对码防暴力破解

**Files:**
- Modify: `core/src/types.ts`
- Modify: `core/src/pairing.ts`
- Modify: `core/src/index.ts`

- [x] **Step 1: 添加类型定义**

在 `core/src/types.ts` 末尾添加：

```typescript
export interface RateLimitEntry {
  count: number;
  resetTime: number;
}
```

- [x] **Step 2: 添加配对码刷新功能**

替换 `core/src/pairing.ts` 全部内容为：

```typescript
import { randomInt } from "node:crypto";

let currentToken = "";

export function generatePairingToken(): string {
  currentToken = String(randomInt(100000, 999999));
  return currentToken;
}

export function regeneratePairingToken(): string {
  return generatePairingToken();
}

export function getCurrentToken(): string {
  return currentToken;
}

export function validatePairingToken(input: string, expected: string): boolean {
  return input === expected;
}
```

- [x] **Step 3: 添加频率限制 + 路由 + 自动刷新**

修改 `core/src/index.ts`：

**3a.** 在 import 区域添加：

```typescript
import { regeneratePairingToken } from "./pairing";
import { saveStore } from "./store";
import type { RateLimitEntry } from "./types";
```

**3b.** 在 `getLocalIPs` 函数之后添加频率限制逻辑：

```typescript
const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW = 60000;

function getClientIP(req: any): string {
  return req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count++;
  return true;
}

// 每60秒清理过期记录
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now > entry.resetTime) rateLimitMap.delete(ip);
  }
}, 60000);
```

**3c.** 在 `POST /api/clients/pair` 处理中，在 `readBody` 之前添加频率检查：

```typescript
    const ip = getClientIP(req);
    if (!checkRateLimit(ip)) {
      res.writeHead(429, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Retry-After": "60" });
      res.end(JSON.stringify({ error: "Too many attempts, try again later" }));
      return;
    }
```

并在 `validatePairingToken` 失败处添加日志：

```typescript
    if (!validatePairingToken(parsed.pairingToken, store.pairingToken)) {
      console.log(`[Core] 配对失败: IP=${ip}, 输入=${parsed.pairingToken}`);
      json(res, 403, { error: "Invalid pairing token" });
      return;
    }
```

**3d.** 在 `GET /api/pairing-code` 路由之后添加 regenerate 路由：

```typescript
  // POST /api/pairing-code/regenerate
  if (req.method === "POST" && url.pathname === "/api/pairing-code/regenerate") {
    const newCode = regeneratePairingToken();
    store.pairingToken = newCode;
    saveStore(store);
    console.log(`[Core] 配对码已刷新: ${newCode}`);
    json(res, 200, { code: newCode });
    return;
  }
```

**3e.** 在 `server.listen()` 之前添加 30 分钟自动刷新：

```typescript
// 30分钟自动刷新配对码
setInterval(() => {
  const newCode = regeneratePairingToken();
  store.pairingToken = newCode;
  saveStore(store);
  console.log(`[Core] 配对码已自动刷新: ${newCode}`);
}, 30 * 60 * 1000);
```

- [x] **Step 4: 验证编译**

```bash
cd core && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 5: 提交**

```bash
git add core/src/types.ts core/src/pairing.ts core/src/index.ts
git commit -m "feat(core): add rate limiting, pairing code auto-refresh and regenerate API"
```

---

### Task 9: 最终验证

- [x] **Step 1: 验证全部编译**

```bash
cd core && npx tsc --noEmit
cd ../plugin && npx tsc --noEmit
cd ../display && npx tsc --noEmit
```
Expected: 所有三个模块无类型错误。

- [x] **Step 2: 验证 Display 构建**

```bash
cd display && npx vite build
```
Expected: 构建成功。

- [x] **Step 3: 提交**

```bash
git add -A
git commit -m "chore: final verification after all high-priority fixes"
```
