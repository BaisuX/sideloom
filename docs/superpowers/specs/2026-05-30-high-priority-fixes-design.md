# Sideloom 高优先级问题改造设计

> 日期: 2026-05-30 | 状态: 已实现（2026-06-04 复核）

## 背景

对现有 MVP 进行全面代码审查后，识别出 6 项高优先级问题需优先修复。这些问题直接影响系统的可用性、安全性和可调试性。

## 改造范围

| # | 问题 | 影响模块 | 严重度 |
|---|------|---------|--------|
| 1 | 静默异常吞噬（15+ 处空 catch） | Core / Plugin / Display | 高 |
| 2 | Display 端无自动重连 | Display | 高 |
| 3 | Display 端无响应式布局 | Display | 高 |
| 4 | 插件无键盘导航 | Plugin | 高 |
| 5 | 删除任务无确认 | Plugin | 高 |
| 6 | 配对码无防暴力破解 | Core | 高 |

---

## 1. 静默异常日志

### 现状

全项目约 15 处 `catch {}` 空块，异常发生时无任何输出，导致调试困难。

### 改造方案

为每个空 catch 块添加 `console.error` 输出，格式统一：

- **Core**: `console.error("[Core] <模块>: <描述>", error)`
- **Plugin**: `console.error("[Sideloom] <模块>: <描述>", error)`
- **Display**: `console.error("[Display] <模块>: <描述>", error)`

用户可感知的关键操作失败额外通过 Notice/Toast 提示。不改流程逻辑，只加日志。

### 涉及文件

| 文件 | 位置 | 当前 | 改造 |
|------|------|------|------|
| `core/src/ws-hub.ts:54-55` | JSON parse | `catch {}` | `catch(e) { console.error("[Core] WS: 消息解析失败", e) }` |
| `core/src/ws-hub.ts:77` | WS error | `on("error") {}` | 添加日志 |
| `core/src/index.ts:82` | POST body parse | 无错误日志 | 添加日志 |
| `core/src/store.ts:25` | JSON 文件读取 | 静默回退 | 添加日志 |
| `core/src/config.ts:28` | 配置文件读取 | 静默回退 | 添加日志 |
| `display/src/hooks/useWebSocket.ts:20` | WS 连接 | 吞错误 | 添加日志 + emit 错误事件 |
| `display/src/hooks/useWebSocket.ts:28` | 消息解析 | 吞错误 | 添加日志 |
| `display/src/pages/PairingPage.tsx:32` | 自动检测 | 吞错误 | 添加日志 |
| `plugin/src/main.ts:122,130,146` | 连接/注册 | 吞错误 | 添加日志 + Notice |
| `plugin/src/view.ts:183,239,587` | 文件读写 | 吞错误 | 添加日志 + Notice |

---

## 2. Display 端自动重连 + 过期数据标记

### 现状

WebSocket 断开后无自动重连。用户必须手动点击 "Reconnect" 按钮，该按钮执行 `window.location.reload()` 刷新整页，丢失所有运行时状态。

### 改造方案

**重连策略**：指数退避

```
初始延迟: 1s
退避倍数: ×2
最大延迟: 30s
序列: 1s → 2s → 4s → 8s → 16s → 30s → 30s → ...
连接成功后: 重置延迟为 1s
```

**状态栏三态**：
- 🟢 已连接 — 绿色圆点 + 文字
- 🟡 重连中 (Xs后重试) — 黄色圆点 + 脉冲动画 + 倒计时
- 🔴 未连接 — 红色圆点 + "数据可能过期"

**过期数据标记**：断线超过 30s 后，内容区域叠加半透明遮罩：
- 遮罩层 `background: rgba(0,0,0,0.3)` + 居中文字 "数据可能不是最新 · 正在重连..."
- 连接恢复后自动移除遮罩
- 通过 CSS transition 实现淡入淡出

**实现位置**：`display/src/hooks/useWebSocket.ts`

### 接口变化

`useWebSocket` hook 新增返回：
```typescript
interface UseWebSocketReturn {
  status: "connected" | "reconnecting" | "disconnected";
  isStale: boolean;        // 断线超过30s
  retryIn: number | null;  // 下次重试秒数（reconnecting时）
  // ... 现有接口不变
}
```

---

## 3. 响应式布局

### 现状

Dashboard 三列固定网格 `grid-template-columns: 1fr 1.15fr 1.8fr`，无任何响应式断点。手机上文字极小（10-11px），列宽不足，内容截断。

### 改造方案

提供两种布局模式，用户可在设置中切换。

**断点**：768px

**Tab 模式**（默认，推荐手机使用）：
- ≥768px：保持现有三列网格
- <768px：顶部 Tab 栏（全部/待办/笔记），每屏只显示一个面板
- 时钟信息整合进顶部状态栏
- Tab 切换使用 CSS transition

**堆叠模式**：
- ≥768px：保持现有三列网格
- <768px：三列变为三行垂直排列（`grid-template-columns: 1fr`），全部可见但需滚动

**设置入口**：Dock 栏设置菜单新增 "布局模式" 下拉选项

### 实现要点

- 新增 `LayoutMode` 类型：`"tab" | "stack"`
- 使用 CSS `@media (max-width: 768px)` + 动态 class 控制
- Tab 模式需重构 DashboardPage 的 JSX 结构，抽取面板组件
- 字体大小在移动端适当放大（正文 ≥13px）

---

## 4. 键盘导航

### 现状

插件 Dashboard 全部通过 `innerHTML` 构建 DOM + 事件委托绑定 click 事件。无键盘导航支持，键盘用户完全无法操作。

### 改造方案

在现有事件委托基础上添加键盘支持，不改变 innerHTML 渲染方式。

**任务列表**：
- 每个任务项添加 `tabindex="0"`、`role="listitem"`
- Enter / Space → 切换完成状态
- Delete → 触发删除确认弹窗
- Tab 键在任务间移动焦点

**筛选按钮组**：
- 添加 `role="tablist"` 到按钮容器
- 每个按钮 `role="tab"` + `aria-selected`
- 左右箭头键切换筛选器
- Enter / Space 激活当前筛选器

**焦点样式**：
- 复用已有 `:focus-visible` 样式
- 添加 `.task-item:focus-visible { outline: 2px solid var(--interactive-accent); }`

### 实现位置

- `plugin/src/view.ts` — 事件处理中添加键盘事件监听
- `plugin/styles.css` — 补充 focus-visible 样式

---

## 5. 删除确认弹窗

### 现状

点击任务项的 × 按钮直接删除，无确认步骤，不可撤销。

### 改造方案

使用 Obsidian `Modal` API 实现确认弹窗：

```
┌──────────────────────────┐
│ Sideloom                 │
├──────────────────────────┤
│                          │
│ 确定要删除待办事项         │
│ "完成项目报告" 吗？        │
│                          │
│ 此操作不可撤销             │
│                          │
├──────────────────────────┤
│           [取消] [确认删除] │
└──────────────────────────┘
```

- 标题：`Sideloom`
- 确认按钮：红色背景 `#e5534b`
- 取消按钮：灰色背景
- 确认后执行原有删除逻辑
- 取消或点击遮罩关闭弹窗

### 实现位置

`plugin/src/view.ts` — 创建 `ConfirmDeleteModal extends Modal` 类，替换原有直接删除逻辑。

---

## 6. 配对码防暴力破解

### 现状

- 6 位数字配对码（仅 100 万种组合）
- 无频率限制，LAN 内可爆破（~3 小时可穷举）
- 配对码生成后永不过期，重启 Core 才刷新
- 无手动刷新 API

### 改造方案

**频率限制**：
- IP 级别：同一 IP 1 分钟内最多 5 次配对尝试
- 超限返回 `429 Too Many Requests` + `Retry-After` 头
- 存储：内存 `Map<ip, {count, resetTime}>`，每 60s 自动清理过期记录

**配对码有效期**：
- 生成后 30 分钟自动刷新（`setInterval` 定时重新生成）
- 刷新后旧码失效

**手动刷新 API**：
- `POST /api/pairing-code/regenerate`
- 无需认证（Core 在本地运行）
- 返回新的配对码

### 涉及文件

| 文件 | 改动 |
|------|------|
| `core/src/pairing.ts` | 新增 `regeneratePairingCode()` 导出 |
| `core/src/index.ts` | 新增 rate limiter 中间件 + `/regenerate` 路由 |
| `core/src/types.ts` | 新增 RateLimitEntry 类型 |

---

## 不影响的范围

- 不改变现有消息协议
- 不改变存储格式
- 不引入新依赖（频率限制用内置 Map 实现）
- 不修改 Core 与 Plugin 之间的 WS 消息流
- 不改变 Display 的 WebSocket 消息处理逻辑
