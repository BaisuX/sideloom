# Sideloom v1.1.0 协议细化

## 目标

v1.1.0 协议调整集中在两部分：

1. 待办完成状态同步统一使用稳定 `taskId`
2. 新增按路径请求笔记内容的消息链路

---

## 一、任务 markdown 格式

建议格式：

```md
- [ ] 任务描述 | id:tsk_abc123 | priority:high | due:2026-05-31
  - [x] 子任务 | id:tsk_def456 | priority:medium | completed:2026-06-18
```

### 字段说明

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | 是 | 稳定任务 ID，顶层任务和子任务都必须有 |
| `priority` | 否 | `high` / `medium` / `low` |
| `due` | 否 | 截止日期，格式 `YYYY-MM-DD` |
| `completed` | 否 | 完成日期，格式 `YYYY-MM-DD` |

### 规则

- `plugin` 为 `id` 唯一发行方
- `display` 仅读取并透传 `id`
- `id` 不依赖任务顺序，不依赖任务文案

---

## 二、WS 消息定义

### 1. kanban:sync

用途：

- `plugin -> core -> display`
- 整份待办清单推送

```ts
{
  type: "kanban:sync",
  payload: {
    name: string,
    content: string,
    targetDisplayId?: string
  }
}
```

说明：

- `content` 为包含稳定 `id` 的 markdown 文本
- `core` 可转为 `kanban:update`

---

### 2. kanban:update

用途：

- `core -> display`
- 下发整份待办清单

```ts
{
  type: "kanban:update",
  payload: {
    name: string,
    content: string
  }
}
```

---

### 3. kanban:task-update

用途：

- `display -> core -> plugin`
- 回写任务完成状态

```ts
{
  type: "kanban:task-update",
  payload: {
    listName: string,
    taskId: string,
    done: boolean,
    completedAt?: string
  }
}
```

### 字段说明

| 字段 | 必填 | 说明 |
|------|------|------|
| `listName` | 是 | 当前待办清单名称 |
| `taskId` | 是 | 稳定任务 ID |
| `done` | 是 | 是否完成 |
| `completedAt` | 否 | 完成日期，取消完成时可省略 |

### 约束

- `taskId` 是唯一定位依据
- `label` 不再参与业务定位

---

### 4. note:request

用途：

- `display -> core -> plugin`
- 请求按路径读取文档

```ts
{
  type: "note:request",
  payload: {
    path: string
  }
}
```

### 字段说明

| 字段 | 必填 | 说明 |
|------|------|------|
| `path` | 是 | Obsidian vault 内 markdown 路径 |

### core 转发约束

- `core` 应识别请求来源 display
- 转发给 plugin 时应携带来源 displayId

---

### 5. note:sync / note:update

v1.1.0 建议统一响应结构为：

```ts
{
  type: "note:update",
  payload: {
    path: string,
    title: string,
    content: string,
    targetDisplayId?: string
  }
}
```

### 字段说明

| 字段 | 必填 | 说明 |
|------|------|------|
| `path` | 是 | 文档路径 |
| `title` | 是 | 展示标题 |
| `content` | 是 | markdown 原文 |
| `targetDisplayId` | 否 | 指定仅某个 display 接收 |

### 返回规则

- 如果有 `targetDisplayId`，仅定向返回
- 如果无 `targetDisplayId`，保留广播行为

### 6. note:error

用途：

- `plugin -> core -> display`
- 返回关联文档不存在或读取失败

```ts
{
  type: "note:error",
  payload: {
    path: string,
    message: string,
    targetDisplayId?: string
  }
}
```

说明：

- `message` 当前用于区分 `note_not_found` / `note_read_failed`
- `targetDisplayId` 存在时由 `core` 定向回发给对应 display

---

## 三、状态机约束

### Display 任务状态

1. 收到 `kanban:update`
2. 用 markdown 中的 `id` 解析任务树
3. 勾选任务时发送 `kanban:task-update`
4. 本地按 `taskId` 做 optimistic update

### Display 笔记状态

1. 点击任务引用
2. 发出 `note:request`
3. `notes panel` 进入 `loading`
4. 收到 `note:update`
5. 更新当前文档与解析后的 blocks
6. `notes panel` 进入 `idle`

### Plugin 笔记响应

1. 收到 `note:request`
2. 校验 path
3. 读取 markdown 内容
4. 返回 `note:update`

---

## 四、兼容性策略

### 旧任务文件

- `plugin` 读取时若无 `id`，自动补齐并保存
- `display` 可临时兼容无 `id` 的内容，但不作为最终正确性依据

### 旧 display

- 若旧 display 仍发送不带 `taskId` 的消息，`plugin` 可短期记录日志并拒绝作为正式回写路径

### 多 display 并发

- `note:request` 必须定向返回，避免多设备串台
- `kanban:sync` 保持广播或按需定向，不影响 v1.1.0 目标
