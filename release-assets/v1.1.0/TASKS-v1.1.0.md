# Sideloom v1.1.0 开发任务清单

## 开发目标

v1.1.0 包含两项核心能力：

1. 待办清单完成状态同步稳定覆盖顶层任务、子任务和重名任务
2. `display` 点击任务关联文档后，直接切换 `notes panel` 展示该文档内容

---

## 里程碑

### M1：稳定任务 ID

交付目标：

- markdown 中持久化任务 `id`
- `plugin` / `display` 统一以 `taskId` 作为任务身份
- `kanban:task-update` 仅按 `taskId` 回写

当前状态：已完成并通过联调

### M2：关联文档切换链路

交付目标：

- `display` 发起 `note:request`
- `core` 支持定向转发和定向返回
- `plugin` 支持按路径读取文档并回推
- `display` 可切换 `notes panel`

当前状态：已完成并通过联调

### M3：体验与容错

交付目标：

- 文档加载中和失败态
- 当前文档高亮
- 同文档点击防重复请求
- 多 display 在线不串台

当前状态：已完成核心范围

- 已补 loading / error 状态
- 已补当前文档高亮
- 已补同文档防重复请求
- 已补竖屏下点击关联文档自动切换到 `notes panel`

---

## 一、Plugin 包任务

涉及目录：

- `plugin/src/view.ts`
- `plugin/src/main.ts`

### P1. 扩展任务模型

- 为 `TaskItem` 增加稳定 `id`
- 保持现有字段：
  - `label`
  - `priority`
  - `due`
  - `done`
  - `completedAt`
  - `children`

验收：

- 顶层任务和子任务都带 `id`

### P2. 扩展 markdown 解析与写回

- 扩展任务正则，支持解析 `id:<value>`
- `taskToMarkdown()` 写回 `id`
- 写回格式保持与 `priority/due/completed` 同级

验收：

- 保存待办文件后，每条任务行都包含 `id`

### P3. 旧任务自动迁移

- 加载旧任务文件时：
  - 有 `id` 则复用
  - 无 `id` 则自动生成
- 首次加载旧文件后自动保存

验收：

- 历史 `sideloom-tasks*.md` 无需手工修改即可完成升级

### P4. 新建任务统一生成稳定 ID

- 新建顶层任务生成稳定 ID
- 新建子任务生成稳定 ID
- 不再依赖顺序型 ID 作为同步身份

验收：

- 新创建任务保存到文件后，`id` 不随排序变化

### P5. 完成状态回写按 taskId

- `applyTaskUpdate()` 仅按 `taskId` 查找任务
- 去掉基于 `label` 的业务兜底逻辑
- 子任务回写必须支持

验收：

- 顶层任务、子任务、重名任务回写全部稳定

### P6. 按路径推送笔记

- 新增 `pushNoteByPath(path, targetDisplayId?)`
- 校验：
  - 文件存在
  - 为 markdown 文件
- 读取内容并发出 `note:update`

验收：

- 给定 path 能正确推送对应文档内容

### P7. 接收 note:request

- 在 `main.ts` 消息分发里处理 `note:request`
- 调用 `pushNoteByPath()`

验收：

- `display` 点击关联文档后，`plugin` 能收到并响应

---

## 二、Core 包任务

涉及目录：

- `core/src/ws-hub.ts`
- `core/src/types.ts`

### C1. 扩展消息类型说明

- 在类型定义和代码注释中补充：
  - `note:request`
  - 定向 `note:update`

验收：

- 协议语义在代码中可读

### C2. 新增 note:request 分支

- 接收来自 display 的 `note:request`
- 将请求转发给 producer/plugin
- 补充来源 displayId

验收：

- 请求可从 display 到达 plugin

### C3. 支持 note:update 定向返回

- 如果 `payload.targetDisplayId` 存在，则只发给该 display
- 否则保留原有广播行为

验收：

- 两台 display 在线时，请求仅影响当前设备

### C4. 保持 kanban:task-update 透传

- 确保 `taskId` 原样透传
- 不对业务字段做额外处理

验收：

- `taskId` 在 `display -> core -> plugin` 链路中不丢失

---

## 三、Display 包任务

涉及目录：

- `display/src/utils/parse.ts`
- `display/src/pages/DashboardPage.tsx`
- `display/src/hooks/useWebSocket.ts`

### D1. 扩展任务解析

- 解析 markdown 中的 `id`
- 若旧数据无 `id`，允许临时 fallback，但不作为最终正确性依赖

验收：

- 收到带 `id` 的待办内容后，任务树中都保留原始 `id`

### D2. 完成状态回写按 taskId

- 勾选任务时发送：
  - `listName`
  - `taskId`
  - `done`
  - `completedAt`
- 本地 optimistic update 也按 `taskId` 递归更新

验收：

- 子任务和重名任务在 display 勾选时不串改

### D3. 重构 notes panel 状态

- 为 notes panel 引入独立状态：
  - `path`
  - `title`
  - `content`
  - `blocks`
  - `noteStatus`

验收：

- notes panel 能区分当前文档和当前加载状态

### D4. 将任务关联文档改为可点击交互

- 任务引用由纯文本改为按钮
- 点击后发出 `note:request`

验收：

- 点击任务引用能触发请求

### D5. 响应 note:update

- 收到 `note:update` 后：
  - 更新当前 note 状态
  - 重新解析 markdown
  - 切换 notes panel

验收：

- notes panel 内容可被任务引用切换

### D6. 体验细节

- 点击同一路径不重复请求
- 当前展示中的引用按钮高亮
- 加载失败时显示错误提示

验收：

- notes panel 交互顺畅，状态可理解

---

## 四、测试仓库任务

涉及目录：

- `test-vault/.obsidian/plugins/sideloom/`
- `test-vault/.../sideloom-tasks.md`

### T1. 旧任务样例

- 保留一份无 `id` 的旧格式待办文件用于迁移验证

### T2. 新任务样例

- 准备带 `id` 的顶层任务
- 准备带 `id` 的子任务
- 准备重名任务样例

### T3. 关联文档样例

- 准备 2-3 个任务引用不同 markdown 文档
- 至少包含一个子任务关联文档

---

## 五、文档与发布任务

涉及目录：

- `release-assets/v1.1.0/`

### R1. 协议文档

- 完成 `PROTOCOL-v1.1.0.md`

### R2. 测试清单

- 完成 `TESTS-v1.1.0.md`

### R3. 版本说明

- 开发完成后补 `RELEASE-v1.1.0.md`

---

## 推荐执行顺序

1. `plugin`：稳定任务 ID + 自动迁移
2. `display`：解析 `id` + 按 `taskId` 回写
3. 联调待办完成状态同步
4. `core`：`note:request` + 定向 `note:update`
5. `plugin`：按路径推送笔记
6. `display`：点击引用切换 notes panel
7. 补体验细节
8. 更新 `test-vault`
9. 更新版本文档与发布材料
