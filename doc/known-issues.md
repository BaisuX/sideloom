# Sideloom 已知问题与排查笔记

> 记录实际遇到、尚未修复或需要规避的 bug，以及对应的根因分析、验证方法和修复方向。

---

## 📌 Issue #1: HBuilderX APK 上二维码扫码无反应

**状态**：✅ 已修复（方案 A），⏸ 待真机验证
**影响范围**：HBuilderX 5+ 打包的真机 APK
**首次记录**：2026-06-01
**修复提交**：`4e42c9c`（调试控制台） + 本次 fallback 提交

### 现象

- ✅ 摄像头能正常调用（`getUserMedia` 成功）
- ✅ 视频流在页面上正常播放
- ❌ 二维码扫描完全无反应（无 `setScanResult` 触发）
- ❌ 用户看不到任何错误提示
- 📍 HBuilderX 本地模拟器一切正常
- 📍 真机 APK 失败
- 📍 浏览器打开 PWA 站点（`vite dev` / `vite preview`）正常

### 关联代码

| 角色 | 文件 | 关键位置 |
|------|------|---------|
| 入口 | `display/src/pages/PairingPage.tsx` | `startCameraScan` `L287-306` / `tryQrScanner` `L308-350` |
| 摄像头检测 | `node_modules/qr-scanner/qr-scanner.min.js` | `hasCamera()` |
| Worker 创建 | 打包后 `display/dist/assets/index-DiuwsV-X.js:232702` | `createQrEngine()` |
| Worker Stub | `display/dist/assets/qr-scanner-worker.min-D85Z9gVD.js` | `createWorker` 导出 |
| 错误吞噬 | qr-scanner `_scanFrame` 内部 try/catch | `_onDecodeError(e) → console.log(e)` |

### 数据流追踪

```
点击「扫码连接」
  → startCameraScan()
    → tryQrScanner()
      → new QrScanner(video, callback, options)          ← 同步构造
          └─ this._qrEnginePromise = e.createQrEngine() ← 异步启动，不抛错
                └─ return import("./qr-scanner-worker.min-D85Z9gVD.js")
                    .then(r => r.createWorker())
                      └─ new Worker(URL.createObjectURL(
                          new Blob([...inlined worker code...],
                                   {type: "application/javascript"})))
      → scanner.start()                                  ← 打开摄像头（成功）
      → _onPlay → _scanFrame()                            ← 每帧调 decode
          └─ e.scanImage(video, {qrEngine: this._qrEnginePromise, ...})
              └─ _qrEnginePromise rejected → _onDecodeError(e)
                  └─ console.log(e)                       ← 只打 console，无 UI 反馈
```

**关键事实**：

1. `createQrEngine()` 是 async 函数，返回 Promise。Worker 创建失败时 Promise **reject**，但不抛同步异常。
2. `tryQrScanner()` 的 `try/catch` 只捕获 `scanner.start()` 的同步错误，**不捕获** `createQrEngine()` 异步 reject。
3. `_onDecodeError` 内部只 `console.log(e)`，**没有任何 UI 反馈**。
4. 原生 `plus.barcode.scan` fallback 路径**永远不会触发**，因为错误没冒泡到 `startCameraScan` 的外层 try/catch。

### 根本原因

**HBuilderX 5+ APK 使用 `file://` 协议加载应用，导致 `Worker` 创建失败。**

| 环境 | 加载协议 | Worker 行为 | 扫码结果 |
|------|---------|------------|---------|
| HBuilderX 本地模拟器 | `http://localhost:8848/...` | ✅ 正常（有明确 origin） | ✅ |
| 真机 HBuilderX 5+ APK | `file:///android_asset/apps/H5605BF51/www/index.html` | ❌ opaque origin 拦截 | ❌ |
| 浏览器开发/PWA | `http://localhost:30002` | ✅ 正常 | ✅ |

**机制**：

1. `file://` 协议下，Chromium 把每个 `file://` 文档视作独立的 **opaque origin**（不透明源）。
2. 早期 Chromium WebView（v130 之前）有一个 bug，允许跨 `file://` 的 Worker 加载。
3. WebView v130+ 修复了此 bug，导致：
   - 动态 `import('./qr-scanner-worker.min-...js')` 解析为另一个 `file://` URL，与当前文档属于**不同 opaque origin** → 跨域拦截
   - 即便 import 成功，`new Worker(URL.createObjectURL(new Blob([...])))` 的 blob: URL 虽然理论上继承创建者 origin，但**在 `file://` 上下文下 blob: Worker 也可能被拒绝**
4. 摄像头 / `getUserMedia` 由 HBuilderX plus 容器单独放行（视为安全上下文），所以**能开摄像头但扫不了码**

### 证据链

| 证据 | 来源 |
|------|------|
| Chromium v130+ 修复跨 `file://` Worker 加载的 bug | [Cordova-Android 项目中 Web Worker 的兼容性问题](https://blog.gitcode.com/df3833c3e79336c865cd6a46de90038d.html) |
| SDK 30/34 模拟器正常、真机异常（WebView 版本差异） | 同上 |
| qr-scanner 用 blob: URL 加载 Worker，CSP 严格时失败 | [GitHub Issue #221](https://github.com/nimiq/qr-scanner/issues/221) |
| qr-scanner 移动端真机 timeout（vs 模拟器） | [GitHub Issue #51](https://github.com/nimiq/qr-scanner/issues/51) |
| `blob:` URL 继承 origin 但 `file://` 下行为特殊 | [MDN Worker 文档](https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker) |
| HBuilderX APK 默认 `file://` 协议 + 跨域限制 | [DCloud 问答 - uniapp 打包 H5 无法用 file://](https://ask.dcloud.net.cn/question/217878) |

### 验证方法（待执行，不需改代码）

**方法 A：Chrome DevTools 远程调试（推荐）**

1. 手机开启 USB 调试模式
2. 电脑 Chrome 访问 `chrome://inspect/#devices`
3. 找到 HBuilderX 应用的 WebView（Android System WebView），点 inspect
4. 触发扫码，**看 Console 面板报错**。预期错误类似：
   - `DOMException: Failed to construct 'Worker': Script at 'blob:...'`
   - `Refused to create worker from 'blob:...' because of CSP`
   - `TypeError: Failed to fetch dynamically imported module`
   - 或 `Uncaught (in promise) DOMException`

**方法 B：临时埋点（不改业务代码，只加日志）**

在 `PairingPage.tsx:308` 的 `tryQrScanner` 入口加：
```ts
console.log("[debug] tryQrScanner entered");
const hasCamera = await QrScanner.hasCamera();
console.log("[debug] hasCamera =", hasCamera);
```

在 qr-scanner 内部 `createQrEngine` 调用的 `.then(r => r.createWorker())` 链上链 `.catch(e => console.error("[debug] worker create failed", e))`。

如果 `worker create failed` 报错，就是本 issue。

**方法 C：APK 内置控制台**（见下方案 2+3）

---

### 修复方向（待选）

| 方案 | 改动量 | 副作用 | 推荐度 |
|------|--------|--------|--------|
| **A. 抓 worker 失败立即 fallback 到 `plus.barcode` 原生扫码** | 小（~30 行） | 仍依赖设备有原生扫码；浏览器场景需保留 qr-scanner 路径 | ⭐⭐⭐ |
| **B. 强制走 `plus.barcode`** | 小 | 仅在 APK 内可用；浏览器/H5 需回退 qr-scanner | ⭐⭐ |
| **C. 用 jsQR / 自写在主线程解码** | 中 | 扫码时主线程轻微卡顿，无外部 Worker 依赖 | ⭐⭐ |
| **D. HBuilderX 改用 `https://localhost` 协议（WebViewAssetLoader）** | 配置层 | 需重新打包；HBuilderX 5+ 旧文档支持有限 | ⭐ |
| **E. 升级 qr-scanner + 改用 legacy 内联版** | 小 | 仍是 blob: worker，可能仍被拦截 | ⭐ |

**推荐**：**方案 A**（抓 worker promise reject → 立即触发 `plus.barcode.scan`），最小改动、最不依赖协议、覆盖最广。

### 修复后的预期行为

- APK 上扫码页点击「扫码连接」
- 摄像头打开（`getUserMedia` 成功）
- qr-scanner Worker 创建失败（被 `file://` 拦截）
- 监听 promise reject → 立即调用 `plus.barcode.scan`
- 弹出 HBuilderX 原生扫码 UI
- 识别成功 → 走原有的 `extractPairingParams` 路径 → 触发配对流程

### 已实施的修复

修改 `display/src/pages/PairingPage.tsx` 的 `tryQrScanner`：

1. 给 `QrScanner` 构造函数传入 `onDecodeError` 回调（qr-scanner 内部 `_scanFrame` catch 触发）
2. 回调内检测 `(window as any).plus?.barcode` 是否存在：
   - 存在（HBuilderX APK 环境）→ 销毁当前 qr-scanner、提示「扫码引擎不可用，正在切换到系统扫码…」300ms 后调 `startNativeBarcodeScan()`
   - 不存在（浏览器）→ 保持现状，让 `_onDecodeError` 静默吞掉
3. `fellBack` 标志位防止重复 fallback（onDecodeError 可能在多帧中重复触发）
4. 同步通过 `recordDebug("warn", "console", ...)` 记录到调试控制台，方便排查

**为什么用 onDecodeError 而不是预检 engine**：
- `QrScanner.createQrEngine()` 每次调用都新建 worker，每次都会重复 import，浪费一次
- onDecodeError 是 qr-scanner 内部自带的失败信号，零额外开销
- 在 file:// APK 场景下，Worker 加载失败必然触发 onDecodeError；浏览器场景下「找不到二维码」不抛错、不触发

**待真机验证**（需 HBuilderX 5+ 重新打包 APK）：
- 摄像头是否成功打开
- 是否自动弹出原生扫码 UI
- 识别配对码后是否进入 Dashboard

---

## 📌 Issue #2: 缺少 APK 内置调试控制台

**状态**：⏸ 计划中（待 Issue #1 修复方案选定后实施）
**目标**：在无 USB 调试环境下，能在 APK 内查看 JS 错误

### 背景

当前调试手段：
- ❌ 真机 APK 装好后，WebView 内的 `console.log/error` 看不到
- ✅ HBuilderX IDE「运行到手机」时，IDE 控制台可看（但需 USB + IDE 一直开着）
- ❌ 缺少 Issue #1 这种"silent failure"的快速诊断手段

### 方案对比

| 方案 | 包大小 | 功能 | 风险 | 适用场景 |
|------|--------|------|------|---------|
| **vConsole** | ~70KB gzipped | Console / Network / System / Element 四面板 | 浮层遮挡扫码区 | 临时排查、可一键关 |
| **eruda** | ~100KB gzipped | 比 vConsole 更全 | 同上、更重 | 深度排查 |
| **自写日志面板** | < 2KB | 环形缓冲最近 100 条 + 浮窗 | 无 | 长期内置、按需展开 |
| **错误 Toast** | 0 | 劫持 `console.error` 弹 Toast | 一次性、最轻 | 快速发现 silent error |

### 推荐：方案 2 + 3 组合

- **轻量长期方案**：自写日志面板（环形缓冲 + 浮窗 + 抽屉展开），用于日常 silent error 发现
- **零成本保险**：劫持 `console.error` / `unhandledrejection` 弹 Toast，确保重要错误不遗漏
- **可选日志镜像**：通过 `plus.android.log(...)` 同步到 native logcat，方便 HBuilderX IDE 调试时也能看

### 设计约束

1. **不挡扫码区**：浮窗默认右下角，展开时只占屏幕下 1/3
2. **条件加载**：
   - 入口：长按 PairingPage 顶部 logo 3 秒 / URL `?debug=1` / 3 指点击
3. **持久化**（可选）：`localStorage` 限 5MB / `plus.io` 写文件
4. **导出**（可选）：分享日志到微信/邮件
5. **网络抓取**（可选）：劫持 `fetch` 抓 `/api/pairing-code`、`/api/clients/pair` 错误

### 待确认的决策点

| # | 决策项 | 候选 |
|---|--------|------|
| 1 | 触发方式 | 长按 logo / `?debug=1` URL / 摇一摇 / 三指点击 |
| 2 | 生产包是否带 | 调试代码常驻（`?debug=1` 控制）/ 只在 debug 构建包含 |
| 3 | 是否同步 logcat | 是 / 否 |
| 4 | 是否导出 | 分享按钮 / 不导出 |
| 5 | 是否抓网络 | 是 / 否 |

### 实施优先级

建议在 **Issue #1 选定方案 A 后** 一起实施，因为：
- Issue #1 修复后会发现"Worker 失败 → fallback 原生扫码"，需要日志确认 fallback 触发
- 日志面板能同时帮排查其他潜在 silent error（之前修过的 Notification guard 同样 silent）

---

## 📚 参考文献

- [Cordova-Android 项目中 Web Worker 的兼容性问题](https://blog.gitcode.com/df3833c3e79336c865cd6a46de90038d.html)
- [qr-scanner GitHub Issue #221 - jsqr loads worker by blob (inline) which breaks in strict CSP](https://github.com/nimiq/qr-scanner/issues/221)
- [qr-scanner GitHub Issue #51 - Scanner error: timeout once using webpack](https://github.com/nimiq/qr-scanner/issues/51)
- [MDN - Worker() constructor](https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker)
- [DCloud 问答 - uniapp 打包 H5 无法用 file://](https://ask.dcloud.net.cn/question/217878)
- [CSDN - HBuilderX APK 在 Android 10+ 加载 file:// 失败](https://wenku.csdn.net/answer/9dij3tzgukrg)

---

## 📌 Issue #3: 旧 Android 设备 APK 白屏（HUAWEI nova 3e 等）

**状态**：📋 待排期，详见 [specs/2026-06-02-old-webview-compat.md](./specs/2026-06-02-old-webview-compat.md)
**影响范围**：HBuilderX 5+ 真机 APK（Android 8 及更早，系统 WebView Chrome 61-64）
**首次记录**：2026-06-02

### 现象

- 模拟器 / 桌面浏览器 / 新手机 APK 一切正常
- HUAWEI nova 3e（Android 8 + EMUI 8.0）安装 APK 后**完全白屏**
- 设备 WebView 因华为/Google 关系紧张长期未更新，停留在 Chrome 64 左右

### 根因

Vite 默认 `build.target: 'esnext'` 不做语法降级。bundle 中残留 4 处 `??`（ES2020），Chrome 80+ 才支持，Chrome 64 解析报 `SyntaxError: Unexpected token ?`，React 树未挂载。

### 修复计划（待排期）

- `vite.config.ts` 加 `build.target: 'chrome61'`
- `PairingPage.tsx` 1 处 `Promise.allSettled` 改手写实现
- 重新 build + 真机回归

详见配套 spec。

---

## 📌 Issue #4: HBuilderX APK 启动期 `unhandledrejection`（ServiceWorker 注册失败）

**状态**：✅ 已修复，⏸ 待真机验证
**影响范围**：HBuilderX 5+ 真机 APK（file:// 协议）
**首次记录**：2026-06-02
**关联 Issue**：与 Issue #1 在同一真机测试中暴露

### 现象

- HBuilderX 真机 APK 启动后，调试控制台「错误」标签出现：
  ```
  TypeError: Failed to register a ServiceWorker:
    The URL protocol of the current origin ('file://') is not supported.
      at file:///android_asset/apps/H5605BF51/www/registerSW.js:1:98
  ```
- 来源标记为 `unhandledrejection`
- 是否导致「点击扫码闪退」未单独验证，但理论上会污染 JS 上下文（取决于 WebView 严格度）

### 根因

| 证据 | 内容 |
|------|------|
| `display/dist/registerSW.js`（136B）| 由 vite-plugin-pwa `autoUpdate` 模式自动生成，**缺少 `.catch()`** |
| `display/dist/index.html` L15 | `<script id="vite-plugin-pwa:register-sw" src="./registerSW.js">` 自动注入 |
| W3C ServiceWorker 规范 | ServiceWorker 仅允许在 `http://` / `https://` 注册，file:// 下 `navigator.serviceWorker.register()` 直接 reject |
| HBuilderX APK 协议 | `file:///android_asset/apps/H5605BF51/www/`，**非 secure context** |

**机制**：
1. vite-plugin-pwa 在 `vite build` 时自动生成 `registerSW.js` 并插入到 `index.html`
2. 脚本对 `navigator.serviceWorker.register()` 的返回 Promise **没有任何错误处理**
3. file:// 协议下 register() reject 成 TypeError
4. 触发 `unhandledrejection` 事件
5. Chromium 默认仅 `console.error` 记录，但部分 Android WebView 版本（含 HBuilderX 包装）会进一步处理，潜在导致 JS 上下文异常

### 与 Issue #1 的区别

| 维度 | Issue #1 | Issue #4 |
|------|---------|----------|
| 触发时机 | 用户点扫码后 | 应用启动时（page load） |
| 触发原因 | qr-scanner Worker 跨 file:// 加载失败 | vite-plugin-pwa SW 注册在 file:// 失败 |
| 现象 | 摄像头能开但扫不到 | 控制台 unhandledrejection 噪声 |
| 修复 | onDecodeError 兜底 plus.barcode | 禁用自动注册 + 手写协议判断 |
| 独立验证 | 需要点扫码 | 启动即可观察控制台 |

### 修复

| 文件 | 改动 |
|------|------|
| `display/vite.config.ts` | `VitePWA({ ..., injectRegister: false })` — 禁掉自动注入 |
| `display/index.html` | 新增 inline `<script>`：仅在 `https?://` 协议下注册，且带 `.catch()` |
| `display/dist/registerSW.js` | 删除（不再生成，APK 包减少 136B）|
| `display/dist/sw.js` + `workbox-*.js` | 保留（HTTPS PWA 部署仍可用）|

**修复后行为**：

| 部署环境 | 协议 | SW 注册 | 结果 |
|----------|------|---------|------|
| HBuilderX APK | file:// | ❌ 跳过 | 无 unhandledrejection |
| Mumu / HBuilderX dev | http://localhost:30002 | ✅ 注册 | 无变化 |
| HTTPS PWA 部署 | https:// | ✅ 注册 | SW 缓存生效 |

**待真机验证**：重新打包后启动 APK，调试控制台「错误」标签不应有 `Failed to register a ServiceWorker` 记录。

---

## 📌 Issue #5: HBuilderX APK 冷启动扫码 `视频元素未就绪`

**状态**：✅ 已修复，⏸ 待真机验证
**影响范围**：所有 HBuilderX 真机 APK（特别是冷启动后**第一次**点扫码）
**首次记录**：2026-06-02
**关联 Issue**：与 Issue #1、#4 在同一真机测试中暴露

### 现象

- HBuilderX APK 冷启动后，第一次点击「扫码连接」
- 调试控制台打印：
  ```
  WRN  [Display] Pairing: qr-scanner 启动失败 视频元素未就绪
  ```
- 后续点击不再复现（热路径下 React commit 很快）

### 根因

`PairingPage.tryQrScanner` 旧实现：

```ts
setScanning(true);
await new Promise((r) => requestAnimationFrame(r));  // 只等 1 帧

const video = videoRef.current;
if (!video) {
  setScanning(false);
  throw new Error("视频元素未就绪");
}
```

**为什么 1 帧不够**：
1. `setScanning(true)` 调度 React re-render
2. 冷启动 + HBuilderX WebView 初始化期间，主线程繁忙
3. React 19 commit + ref 赋值在 1 帧内未完成
4. 后续 `await QrScanner.hasCamera()` 是 async，期间 WebView 还在做其他初始化工作
5. 下一个 rAF 触发时，video 元素仍未挂载

**为什么模拟器不复现**：
- Mumu 模拟器基于 x86 Chromium，主线程空闲率高
- 真机 ARM CPU + 移动 WebView 启动开销更大

### 修复

`PairingPage.tryQrScanner` 改为轮询 30 帧（~500ms）：

```ts
setScanning(true);

let video = videoRef.current;
let attempts = 0;
const maxAttempts = 30;
while (!video && attempts < maxAttempts) {
  await new Promise((r) => requestAnimationFrame(r));
  video = videoRef.current;
  attempts++;
}

if (!video) {
  setScanning(false);
  throw new Error("视频元素未就绪");
}
```

**为什么不直接用 useEffect**：
- 现有代码把 scanner 生命周期（onDecode / options / cleanup）与 button onClick 紧密耦合
- useEffect 重构需提取 scanner 构造 + cleanup，影响 ~50 行
- 轮询方案：~8 行改动、零行为变化、与现有 fallback 链兼容
- 500ms 上限保证失败时仍能 fallback 到 plus.barcode

**待真机验证**：冷启动后第一次点扫码，应能正常打开摄像头（或 fallback 到 plus.barcode），无「视频元素未就绪」错误。

---

## 📌 Issue #6: 代码审查发现的 3 个 Critical 问题

**状态**：✅ 已修复
**发现日期**：2026-06-02
**来源**：最近 5 个提交的代码审查

### Issue #6a: themeObserver 内存泄漏

**文件**：`plugin/src/main.ts:40-43`

`observer` 是局部变量，`this.themeObserver`（第 17 行声明）从未赋值。`onunload()` 中 `this.themeObserver?.disconnect()` 永远是空操作。每次插件重载都会累积一个新的 MutationObserver，造成内存泄漏。

**修复**：`const observer = ...` → `this.themeObserver = ...`

### Issue #6b: pushAllFiles 忽略发送结果

**文件**：`plugin/src/view.ts:296-308`

`sendKanbanSync` 已改为返回 `boolean`，但 `pushAllFiles` 中忽略返回值。WS 断连时仍显示"已推送 N 份清单"，与实际不符。

**修复**：检查 `sendKanbanSync` 返回值，仅成功时 `pushed++`。

### Issue #6c: NotePushModal.onChooseItem 未检查发送结果

**文件**：`plugin/src/view.ts:1483-1492`

与 `pushCurrentNote`（第 787 行）不一致：`pushCurrentNote` 已检查 `sendNoteSync` 返回值，但 `NotePushModal.onChooseItem` 未检查。WS 断连时仍显示"已推送"。

**修复**：检查 `sendNoteSync` 返回值，失败时显示错误提示。
