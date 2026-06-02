# Display 内置调试控制台设计

**日期**：2026-06-02
**关联问题**：[known-issues.md#issue-2](../known-issues.md)
**作用范围**：`display/` 包（浏览器 / PWA / HBuilderX APK）
**实施前置**：无（与 Issue #1 解耦，可独立先做）

---

## 1. 背景与目标

### 1.1 当前痛点

- 真机 APK 安装后，WebView 内 `console.log/error` 无法查看
- HBuilderX IDE「运行到手机」时虽能看控制台，但需 USB 调试 + IDE 一直开着
- Silent failure（如 APK 扫码 worker reject、Notification guard 抛错）当前没有任何提示，用户和开发者都不知道出问题
- 远程用户上报 bug 时，没有日志依据

### 1.2 目标

在 Display SPA 中内置一个**轻量级、低侵入**的调试控制台，满足：

1. APK / 浏览器都能用，无需 USB
2. 普通用户不会误触
3. 体积增量 < 8KB gzip
4. 不影响现有 qr-scanner / wake-lock 等已有逻辑
5. 能抓 console、网络、WebSocket、未捕获异常四类信号
6. 错误能用 Toast 即时可见，不需要主动打开面板

---

## 2. 决策表

| # | 决策项 | 选定 |
|---|--------|------|
| 1 | 触发方式 | 长按页面 logo 3 秒（带触觉反馈） |
| 2 | 生产包是否带 | 常驻（始终打包进 dist） |
| 3 | 拦截范围 | console / fetch / WebSocket / window error & unhandledrejection |
| 4 | 错误反馈 | 右下角 Toast，3 秒淡出 |
| 5 | 导出方式 | navigator.clipboard 复制 JSON（APK 兜底 mailto） |
| 6 | logcat 同步 | 不做（YAGNI） |
| 7 | 摇一摇唤起 | 不做（YAGNI） |

---

## 3. 架构

### 3.1 文件布局

```
display/src/utils/debug/
  ├── store.ts          # 环形缓冲 + 订阅器（无 React 依赖）
  ├── patchers.ts       # 劫持 console / fetch / window error
  └── index.ts          # 暴露 init() / useDebugStore() / openPanel() / debugStore
display/src/components/debug/
  ├── DebugPanel.tsx    # 抽屉式面板（React.lazy 懒加载）
  ├── DebugToast.tsx    # 右下角错误 Toast
  └── debug.css
```

### 3.2 模块职责

| 模块 | 依赖 | 暴露 |
|------|------|------|
| `store.ts` | 无 | `class DebugStore`，方法 `record(entry)` / `recordError(e)` / `recordFetch(...)` / `recordWs(...)` / `subscribe(cb)` / `snapshot()` / `clear()` / `openPanel()` / `isOpen()` |
| `patchers.ts` | `store.ts` | `patchConsole()` / `patchFetch()` / `patchErrors()` — 各自幂等，重复调用安全 |
| `index.ts` | 上面两个 | `init()` 触发全部 patch；`debugStore` 单例；`useDebugStore()` React hook（订阅 + useState） |
| `DebugPanel.tsx` | `index.ts` | 抽屉 UI；通过 `debugStore.subscribe` 实时刷新 |
| `DebugToast.tsx` | `index.ts` | 监听 `recordError`，弹 Toast |

### 3.3 单例策略

`debugStore` 通过 `globalThis.__sideloomDebugStore__` 单例化，模块热更新 / 多次 import 安全。

---

## 4. 数据模型

```ts
export type LogLevel = 'log' | 'info' | 'warn' | 'error';
export type LogKind = 'console' | 'fetch' | 'ws' | 'error';

export interface LogEntry {
  id: number;           // 单调自增
  ts: number;           // Date.now()
  level: LogLevel;
  kind: LogKind;
  text: string;         // 已 stringify 的主体，截断到 500 字
  meta?: LogMeta;       // kind 特有附加信息
}

export interface LogMeta {
  // fetch
  url?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  responsePreview?: string;   // 前 200 字

  // ws
  wsType?: string;
  direction?: 'in' | 'out';
  wsPayload?: string;         // 前 200 字

  // error
  stack?: string;             // 截断到 1000 字
  source?: string;            // 'window.onerror' | 'unhandledrejection'
}
```

### 4.1 缓冲策略

- **主队列**：200 条 FIFO 环形缓冲
- **错误队列**：50 条额外缓冲，与主队列独立。错误同时进主队列和错误队列；主队列淘汰时不影响错误队列。
- 面板「错误」标签从错误队列读，「全部」标签合并两者按时间排序去重。

### 4.2 ID 与时间戳

- `id`：模块加载时初始化为 1，全局递增
- `ts`：`Date.now()`，便于格式化 `HH:mm:ss.SSS`

---

## 5. 拦截器实现

### 5.1 console

```ts
const original = { log: console.log, info: console.info, warn: console.warn, error: console.error };
(['log','info','warn','error'] as const).forEach(level => {
  console[level] = (...args: unknown[]) => {
    original[level].apply(console, args);
    debugStore.record({ kind: 'console', level, text: stringifyArgs(args) });
  };
});
```

- `stringifyArgs`：参数列表逐个 `String(x)` 或 `JSON.stringify(x)`（带 try/catch），join `' '`
- 保留原 console 引用，patch 后**先打原始** 再记录，避免内部 throw 影响业务

### 5.2 window error

```ts
window.addEventListener('error', e => {
  debugStore.recordError({
    text: e.message ?? String(e.error),
    stack: e.error?.stack,
    source: 'window.onerror',
  });
});
window.addEventListener('unhandledrejection', e => {
  const reason = e.reason;
  debugStore.recordError({
    text: typeof reason === 'string' ? reason : (reason?.message ?? JSON.stringify(reason)),
    stack: reason?.stack,
    source: 'unhandledrejection',
  });
});
```

不阻止默认行为（不 `e.preventDefault()`），保证浏览器原有错误流不变。

### 5.3 fetch

```ts
const originalFetch = window.fetch;
window.fetch = async (input, init) => {
  const start = Date.now();
  const url = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url);
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  try {
    const res = await originalFetch(input as RequestInfo, init);
    const duration = Date.now() - start;
    let preview = '';
    try {
      const cloned = res.clone();
      const text = await cloned.text();
      preview = text.slice(0, 200);
    } catch {/* binary or unreadable */}
    debugStore.recordFetch({ url, method, status: res.status, durationMs: duration, responsePreview: preview });
    return res;
  } catch (e) {
    const duration = Date.now() - start;
    debugStore.recordFetch({ url, method, status: 0, durationMs: duration, responsePreview: String(e) });
    throw e;
  }
};
```

- 用 `res.clone()` 防止破坏原 response 流
- 失败也记录（status=0）

### 5.4 WebSocket

**不全局 patch `WebSocket` 构造函数**，原因：qr-scanner 内部、Service Worker 等可能使用 WebSocket，全局 patch 风险较大。

改为在 `display/src/hooks/useWebSocket.ts` 现有代码处显式埋点：

| 位置 | 调用 |
|------|------|
| `socket.onopen` 内 | `debugStore.recordWs({ wsType: 'open', direction: 'in' })` |
| `socket.onclose` 内 | `debugStore.recordWs({ wsType: 'close', direction: 'in', wsPayload: `code=${e.code} reason=${e.reason}` })` |
| `socket.onerror` 内 | `debugStore.recordWs({ wsType: 'error', direction: 'in', level: 'error' })` |
| `socket.onmessage` 解析后 | `debugStore.recordWs({ wsType: msg.type, direction: 'in', wsPayload: JSON.stringify(msg.data).slice(0,200) })` |
| `send(msg)` 内 | `debugStore.recordWs({ wsType: msg.type, direction: 'out', wsPayload: JSON.stringify(msg.data).slice(0,200) })` |

---

## 6. UI 设计

### 6.1 唤起

| 位置 | 元素 | 现有代码 |
|------|------|---------|
| `PairingPage.tsx` | `<img className="plogo" src="./icon.png">` 图标 | `PairingPage.tsx:487` |
| `DashboardPage.tsx` | 状态栏 `.status-dot` 圆点 | `DashboardPage.tsx:456` |

实现：抽取通用 hook `useLongPress(ref, ms, onTrigger)`，3 秒触发 `debugStore.openPanel()`。触发时调用 `navigator.vibrate?.(50)`。

`status-dot` 是 8×8 圆形指示器，普通用户不会主动去长按它，作为隐蔽入口足够。`plogo` 是配对页面顶部 icon，新用户首次打开就在配对页，也方便。

不监听全屏空白区，避免误触。

### 6.2 抽屉面板

- 从屏幕底部上滑，占视口高度 **70%**
- 背景：`backdrop-filter: blur(20px)`，沿用现有毛玻璃风格
- 顶部 toolbar：

  ```
  [全部] [Console] [网络] [WS] [错误 (3)]      [导出] [清空] [×]
  ```

- 列表项布局（等宽字体 13px）：

  ```
  10:23:45.123  ERR  fetch  GET /api/clients → 500 (234ms)
                            → response: {"error":"unauthorized"...
  ```

  点击行展开 meta 详情（stack / 完整 url / 完整 payload）

- 标签页计数：错误标签显示未读错误数量徽章

### 6.3 错误 Toast

- 位置：`position: fixed; right: 16px; bottom: 16px; z-index: 9999`
- 尺寸：320×64
- 样式：红色左边框 + 浅红背景 + 黑字
- 内容：错误 message 单行截断 + 「点击查看」按钮
- 自动消失：3 秒（hover 时停止计时）
- 点击：调用 `openPanel()` 并切到「错误」标签
- 多个错误堆叠：垂直排列，最多 3 个，超出折叠为「+N more」

### 6.4 主题

继承现有 `[data-theme]` CSS 变量，深色 / 浅色自适应。

---

## 7. 导出实现

```ts
async function exportLogs() {
  const json = JSON.stringify(debugStore.snapshot(), null, 2);
  try {
    await navigator.clipboard.writeText(json);
    toast('已复制到剪贴板');
    return;
  } catch {/* fallback */}

  // textarea 兼容方案
  const ta = document.createElement('textarea');
  ta.value = json;
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    toast('已复制到剪贴板');
  } catch {/* */}
  document.body.removeChild(ta);

  // APK 兜底
  if ((window as any).plus?.runtime?.openURL) {
    (window as any).plus.runtime.openURL(`mailto:?subject=Sideloom Debug Log&body=${encodeURIComponent(json.slice(0, 8000))}`);
  }
}
```

---

## 8. 接入点清单

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `display/src/main.tsx` | + 1 行 | `import './utils/debug'` （副作用 init） |
| `display/src/App.tsx` | + 2 行 | 根节点挂载 `<DebugPanel />` + `<DebugToast />` |
| `display/src/pages/PairingPage.tsx` | + ~5 行 | logo 处 `useLongPress(ref, 3000, openPanel)` |
| `display/src/pages/DashboardPage.tsx` | + ~5 行 | 状态栏 logo 同上 |
| `display/src/hooks/useWebSocket.ts` | + ~5 行 | 5 处 `debugStore.recordWs(...)` 埋点 |

不修改 `core/` 和 `plugin/`。

---

## 9. 体积预算

| 模块 | 估算 gzip |
|------|----------|
| `store.ts` + `patchers.ts` + `index.ts` | ≤ 2KB |
| `DebugPanel.tsx` + `DebugToast.tsx` + `debug.css` | ≤ 5KB |
| **首屏 chunk 增量** | < 2KB（store + patchers + 错误 Toast） |
| **懒加载 panel chunk** | ≤ 5KB（首次唤起时加载） |

`DebugPanel` 通过 `const DebugPanel = lazy(() => import('./DebugPanel'))` 隔离。

---

## 10. 测试与验证

> 项目目前无单元测试体系，按现状用手工验证 + 类型检查覆盖：

| 场景 | 验证方法 |
|------|---------|
| 长按 logo 唤起面板 | 浏览器开发环境 + APK 真机各测一次 |
| console.log 出现在面板 | 在 PairingPage 加临时 `console.log('test')`，刷新查看 |
| fetch 拦截 | 输入错配对码触发 `/api/clients/pair` 400，查看面板「网络」标签 |
| WS 消息记录 | 配对成功后查看「WS」标签是否有 `device:online` 等条目 |
| 错误 Toast | 手动 `throw new Error('test')` 在 PairingPage useEffect 中触发 |
| 导出 | 桌面浏览器复制到剪贴板 + APK 上 mailto 跳转 |
| 体积 | `npm run build` 后对比 `dist/assets/index-*.js` size 前后差异 |
| 类型检查 | `npm run build` 通过 |

---

## 11. 不在本期范围

- ❌ DOM/Storage/Cookie 视图（vConsole 风格）
- ❌ 持久化日志到 localStorage / plus.io 文件
- ❌ 同步到 native logcat
- ❌ 摇一摇唤起
- ❌ 远程上传日志
- ❌ 性能指标（FPS / 内存）
- ❌ React DevTools 集成

如未来 Issue #1 修复确认 fallback 工作良好后再评估是否需要。

---

## 12. 风险与权衡

| 风险 | 缓解 |
|------|------|
| patch console 后被某些库（如错误监控）二次 patch，导致丢日志 | `init()` 在 `main.tsx` 最早处调用，先于其他模块 import |
| fetch 响应体 `clone()` 对大响应（>1MB 图片）多占内存 | 仅当 content-type 是 json/text 才读 body；其他类型跳过 preview |
| 抽屉懒加载首次有延迟 | 加载期间显示 spinner，触感反馈先给（vibrate） |
| 长按手势与现有拖拽冲突 | 仅绑定 logo 元素，不在 list/卡片区域生效 |
| 错误队列被噪声 error 刷爆（如 source map 加载失败） | 队列容量 50，超出旧的淘汰；不影响主流程 |

---

## 13. 未来扩展

- 服务端日志上传（用户授权后批量上传 + Issue 自动生成）
- 与 Core 的 `sync:status` 联动，把 push 失败的 sync:status 也归到错误队列
- 调试面板内置「触发 plus.barcode」按钮，方便 Issue #1 修复后做扫码 fallback 验证
