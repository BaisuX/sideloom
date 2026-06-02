# Display 旧版 WebView 兼容方案

**日期**：2026-06-02
**状态**：📋 待排期，未实施
**关联设备**：HUAWEI nova 3e（Android 8 + EMUI 8.0，系统 WebView 估计 Chrome 61-64）
**作用范围**：`display/` 包（仅 Display SPA，不影响 Core / Plugin）
**优先级**：🟡 中（HBuilderX 真机 APK 是核心发布目标，旧设备有用户基础）

---

## 1. 背景

### 1.1 现象

旧手机（HUAWEI nova 3e，Android 8，EMUI 8.0）安装 Display APK 后**白屏**：
- 浏览器 / HBuilderX 模拟器一切正常
- HBuilderX 真机运行（同一 APK）直接白屏
- 设备厂商限制导致 Google Play 不可用，系统 WebView 长期未更新

### 1.2 影响范围

| 环境 | 状态 |
|------|------|
| HBuilderX 模拟器（电脑 Chrome 内核）| ✅ 正常 |
| 桌面 Chrome / Safari / Firefox（最新）| ✅ 正常 |
| 桌面浏览器 PWA | ✅ 正常 |
| HBuilderX 真机 APK（新手机，Android 10+）| ✅ 正常（系统 WebView Chrome 80+）|
| HBuilderX 真机 APK（旧手机，Android 8 之前）| ❌ 白屏 |

---

## 2. 根因分析

### 2.1 关键事实链

| # | 事实 |
|---|------|
| 1 | `display/tsconfig.json` 设 `"target": "ES2022"` |
| 2 | `display/vite.config.ts` **未设** `build.target`，Vite 默认 `esnext`（不做语法降级）|
| 3 | esbuild 默认会把 `?.`（ES2020）降级为三元 `(x==null?void 0:x.y)`，但**不降级 `??`**（ES2020）|
| 4 | 源码使用 `??`（空值合并运算符），bundle 中残留 4 处 |
| 5 | HUAWEI nova 3e Android 8 + EMUI 8.0 + 华为 Google 关系紧张 → 系统 WebView 大概率 **Chrome 61-64**，未更新 |
| 6 | Chrome 80+ 才支持 `??`（nullish coalescing）|
| 7 | HBuilderX 5+ APK 使用**系统 WebView**（`manifest.json` 默认 `"kernel": "WebviewPlus"` / `"UIWebview"`）|
| 8 | JS 解析失败 → `main.tsx` 模块加载中断 → React 树未挂载 → 白屏 |

### 2.2 证据

| 证据 | 验证方法 |
|------|----------|
| `vite.config.ts` 无 `build.target` | `grep -n "build" display/vite.config.ts` |
| Bundle 含 `??` | `grep -c '??[^=]' display/dist/assets/index-*.js` 返回 4 |
| Chrome 64 不支持 `??` | [MDN 可选链浏览器兼容性表](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing#browser_compatibility) |
| 模拟器 OK / 真机白屏 | 用户实测 |
| 设备 WebView 版本 | 实际机器「设置 → 应用 → Android System WebView → 版本号」可查 |

### 2.3 进一步风险（与本根因相邻）

| 风险 | Chrome 要求 | 当前代码使用 | 备注 |
|------|------------|-------------|------|
| `??` (空值合并) | 80+ | `PairingPage.tsx:265` `network-scan.ts:42` 等 | 已被识别为根因 |
| `Promise.allSettled` | 76+ | `PairingPage.tsx:250` 多地址并发探测 | esbuild 不 polyfill 运行时 API |
| `String.replaceAll` | 85+ | 暂未使用 | 风险低 |
| `Object.hasOwn` | 93+ | 暂未使用 | 风险低 |
| `Array.prototype.findLast` | 97+ | 暂未使用 | 风险低 |
| `globalThis` | ES2020 | `store.ts:158` 用了 `window.__sideloomDebugStore__` | 绕开了 globalThis |
| `ResizeObserver` | 64+ | embla-carousel-react 内部 | 临界，需真机验证 |
| `IntersectionObserver` | 51+ | embla-carousel-react 内部 | OK |

---

## 3. 修复方案

### 3.1 决策表

| # | 决策项 | 选定 |
|---|--------|------|
| 1 | Vite `build.target` | `chrome61`（覆盖 Android 8 系统 WebView 几乎所有版本，保留 async/await） |
| 2 | `Promise.allSettled` 处理 | 改为手写 `Promise.all(items.map(p => p.then(v => ({status:'fulfilled',value:v}), e => ({status:'rejected',reason:e}))))`（避免引入 polyfill）|
| 3 | 运行时 API polyfill | 不引入 `core-js`（包体积成本 ~30KB gzipped，与「保持轻量」原则冲突） |
| 4 | 是否回退更低 target | 否，`chrome61` 已覆盖已知最旧设备 |
| 5 | 是否降级 React 19 | 否，React 19 官方支持 evergreen，但 `chrome61` 下未测试；如验证失败考虑用 `@vitejs/plugin-legacy` + systemjs |
| 6 | 触发条件 | **永久生效**（不需要运行时检测；老设备永远走降级路径，新设备多解析几行也不痛） |

### 3.2 改动清单

| 文件 | 改动 | 预估 |
|------|------|------|
| `display/vite.config.ts` | 新增 `build: { target: 'chrome61' }` | 3 行 |
| `display/src/pages/PairingPage.tsx` | 1 处 `Promise.allSettled` 改为手写实现 | ~6 行 |
| `display/src/utils/network-scan.ts` | 检查 `AbortSignal.any` polyfill 已存在（已 OK，无需改）| 0 |
| `display/dist/**` | 重新 build 后由 `git add -f` 同步到 Git（HBuilderX 打包依赖）| 自动 |

### 3.3 关键代码片段

#### vite.config.ts 变更

```ts
export default defineConfig({
  base: "./",
  build: {
    target: "chrome61",   // ← 新增
  },
  plugins: [ /* ... */ ],
  server: { /* ... */ },
});
```

#### Promise.allSettled 手写替换（PairingPage.tsx:250 附近）

```ts
// 旧
const results = await Promise.allSettled(
  candidates.map(async (host) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      const r = await fetch(`http://${host}/api/pairing-code`, { signal: ctrl.signal });
      if (r.ok) return host;
    } catch {} finally { clearTimeout(timer); }
    throw new Error("unreachable");
  })
);
for (const r of results) if (r.status === "fulfilled" && r.value) return r.value;

// 新（等价语义，ES2017+ 兼容）
const results = await Promise.all(
  candidates.map((host) =>
    (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      try {
        const r = await fetch(`http://${host}/api/pairing-code`, { signal: ctrl.signal });
        if (r.ok) return host;
      } catch {} finally { clearTimeout(timer); }
      throw new Error("unreachable");
    })().then(
      (v) => ({ status: "fulfilled" as const, value: v }),
      (e) => ({ status: "rejected" as const, reason: e })
    )
  )
);
for (const r of results) if (r.status === "fulfilled" && r.value) return r.value;
```

---

## 4. 风险与权衡

| 风险 | 缓解 |
|------|------|
| `chrome61` 不覆盖真正 2017 年前的 Android 5/6 设备 | Obsidian 最低要求 Android 7（API 24），这批用户不是目标 |
| React 19 在 chrome61 上未官方测试，可能有隐藏问题 | 修复后真机验证；如不通过考虑 `@vitejs/plugin-legacy` |
| esbuild 降级后 bundle 略大（手写三元比 `??` 啰嗦）| 预估 +0.5-1KB gzipped，可接受 |
| 修复后开发体验：本地 vite dev 也会用 chrome61 target 吗？| Vite dev 默认不应用 build.target（dev 不打包），不影响 |
| 修复可能暴露其他 modern API 缺失（如 BarcodeDetector、WebUSB）| 当前 Display 不依赖这些；qr-scanner fallback 已处理扫码链路 |
| PWA Service Worker 缓存旧 bundle | 修复后首次访问会拿到新 SW + 新 chunk；如用户没刷新 SW 仍指向旧入口，需 `unregister` 一次 |
| embla-carousel-react 内部用了 IntersectionObserver / ResizeObserver | 临界，依赖 chrome61+ 实际支持；需真机验证滑动面板 |

---

## 5. 验证计划

### 5.1 必测场景（修复后）

| 场景 | 设备 | 期望 |
|------|------|------|
| 启动配对页 | HUAWEI nova 3e | 不再白屏，显示「Sideloom Display」标题 + logo |
| 手动输入配对 | HUAWEI nova 3e | 表单可填、提交、配对成功 |
| 扫码连接 | HUAWEI nova 3e | 摄像头打开；如引擎失败自动 fallback 到 plus.barcode |
| 滑动面板 | HUAWEI nova 3e | 竖屏模式左右滑动切面板（验证 embla + ResizeObserver）|
| 主题切换 | HUAWEI nova 3e | 浅色/深色切换无样式错乱 |
| 调试控制台 | HUAWEI nova 3e | 长按 logo 3s 唤起，5 个 tab 正常显示 |
| 体积对比 | 模拟器 | `dist/assets/index-*.js` 大小变化 < +2KB gzipped |

### 5.2 降级风险场景（如不通过需进一步处理）

| 场景 | 故障 | 进一步方案 |
|------|------|------------|
| React 19 在 chrome61 报错 | 白屏 | 引入 `@vitejs/plugin-legacy`，输出 SystemJS + nomodule 双产物，体积 +20-30KB gzipped |
| 第三方依赖（react-router, embla）内部用 chrome70+ API | 白屏 | 同上；或单独评估能否锁定到更老版本 |
| 调试控制台 CSS 用 `backdrop-filter` 不被解析 | 抽屉面板背景失效 | 已有 `@supports` 降级到 `--glass-strong`（var fallback）|

### 5.3 自动化检查（修复后一次性脚本）

```bash
# 1. 确认 bundle 不再有 `??` / `?.`
grep -cE '\?\?[^=]|\?\.' display/dist/assets/index-*.js
# 期望：0

# 2. 确认 bundle 不再有 `Promise.allSettled`
grep -c 'Promise\.allSettled' display/dist/assets/index-*.js
# 期望：0

# 3. 确认 vite.config 已设 target
grep -A1 'build:' display/vite.config.ts
# 期望包含 target: "chrome61"
```

---

## 6. 后续优化（不在本期）

- **CRA / Vite 升级**：当前 Vite 6.4.2；关注 Vite 7+ 对 legacy target 的默认行为
- **React 版本评估**：若 React 19 + chrome61 实测不可用，评估 React 18 兼容性
- **HBuilderX X5 内核**：在 manifest.json 显式指定 `"kernel": "UIWebview"`，避免 X5 内核（Chromium 57，更老）的兼容问题
- **真机测试矩阵**：维护一份「Display 兼容设备清单」，包含每台设备的 WebView 版本、首次测试日期、最后回归日期

---

## 7. 排期建议

| 阶段 | 内容 | 工时估算 |
|------|------|----------|
| 1 | 应用 `build.target: 'chrome61'` + `Promise.allSettled` 重写 | 30 分钟 |
| 2 | 重新 build 并 `git add -f` 同步 dist | 5 分钟 |
| 3 | HBuilderX 真机部署到 HUAWEI nova 3e + 至少 1 台新手机回归 | 1-2 小时（含装包、配对、滑动等） |
| 4 | （如有 React 19 兼容问题）引入 `@vitejs/plugin-legacy` | 2-3 小时 |
| **合计** | | **0.5-1 天** |

---

## 8. 参考资料

- [MDN - Nullish coalescing operator (??) 浏览器兼容性](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing#browser_compatibility)
- [Vite - build.target 文档](https://vitejs.dev/config/build-options.html#build-target)
- [esbuild - target 文档](https://esbuild.github.io/api/#target)
- [HBuilderX - WebView 内核说明](https://ask.dcloud.net.cn/article/12735)
- [React 19 - 浏览器支持声明](https://react.dev/blog/2024/12/05/react-19)
- [Android System WebView 版本历史](https://chromiumdash.appspot.com/releases?platform=Android)
