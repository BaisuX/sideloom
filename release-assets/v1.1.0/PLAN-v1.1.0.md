# Sideloom v1.1.0 方案整理

## 版本目标

v1.1.0 聚焦两项能力增强：

1. `display` 与 `plugin` 的待办清单同步，必须稳定覆盖：
   - 顶层任务
   - 子任务
   - 重名任务
   - 完成状态双向变更
2. `display` 点击待办中的关联文档后，直接切换 `notes panel` 展示对应文档内容

本版本不包含 `display` 侧新增任务能力。

---

## 一、待办清单兼容方案

### 1. 问题归因

当前待办同步的主要问题不是展示格式，而是任务身份不稳定：

- `plugin` 内存中的任务 ID 是运行时生成的
- markdown 文件中没有持久化任务 ID
- `display` 每次收到整份待办内容后，都会重新按顺序生成一套临时 ID
- `display` 回传完成状态时，`plugin` 无法稳定命中子任务和重名任务

这会导致以下风险：

- 子任务勾选状态可能回写失败
- 同名任务可能命中错误对象
- 任务顺序变化后，回写定位不稳定

### 2. 目标设计

为每个任务分配一个**稳定任务 ID**，并将其作为待办同步的唯一身份标识。

稳定任务 ID 需要满足：

- 对顶层任务和子任务都唯一
- 持久化到 markdown
- `plugin`、`core`、`display` 全链路透传
- 回写完成状态时仅按 `taskId` 命中，不再依赖 `label`

### 3. markdown 格式扩展

建议在现有元数据风格中新增 `id` 字段：

```md
- [ ] 任务描述 | id:tsk_abc123 | priority:high | due:2026-05-31
  - [x] 子任务 | id:tsk_def456 | priority:medium | completed:2026-06-18
```

建议说明：

- `id` 与 `priority`、`due` 同级
- 保持现有 `| key:value` 结构，兼容现有解析方式
- 不依赖额外映射文件，便于 Obsidian vault 内直接查看

### 4. ID 生成与归属

`plugin` 作为稳定任务 ID 的唯一发行方：

- 新建顶层任务时生成 ID
- 新建子任务时生成 ID
- 加载旧任务文件时：
  - 如果已有 `id`，直接复用
  - 如果没有 `id`，自动补齐并保存回文件

推荐 ID 形态：

- `tsk_<随机串>`
- 或 `task_<时间戳><随机串>`

原则是顺序无关、内容无关、跨重排稳定。

### 5. 三端职责划分

#### plugin

- 解析和写入任务 `id`
- 对旧任务执行无感迁移
- 回写完成状态时仅使用 `taskId`
- 保持推送到 `display` 的 markdown 中始终带 `id`

#### display

- 从 markdown 中解析 `id`
- 勾选完成状态时将 `taskId` 原样回传
- 不再生成业务意义上的临时任务 ID 作为同步依据

#### core

- 继续中转 `kanban:task-update`
- 无需存储任务数据，仅透传稳定 `taskId`

### 6. 消息协议调整

建议将 `kanban:task-update` 的核心载荷收敛为：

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

说明：

- `taskId` 为必填
- `label` 可以在过渡期保留用于日志，但不再用于任务定位

### 7. 兼容性收益

稳定任务 ID 落地后，可以稳定覆盖：

- 子任务完成状态回写
- 重名任务完成状态回写
- 拖拽排序后的状态回写
- 断线重连后的状态回写
- 多份待办清单切换时的状态回写

---

## 二、点击关联文档切换 Notes Panel 方案

### 1. 当前现状

当前 `plugin` 已支持待办任务关联 Obsidian 文档，形式为：

```md
- [ ] 任务描述 [[folder/note.md]] | priority:high
```

当前 `display` 也已经能够：

- 从任务文本中解析出引用文档
- 在待办项中展示引用标题

但仍存在两个缺口：

1. 任务引用在 `display` 中只是普通文本，不可点击
2. `notes panel` 现在展示的是最近一次被推送的笔记内容，而不是按任务引用动态切换

### 2. 目标交互

目标交互为：

1. 用户在 `display` 的待办项中点击关联文档
2. `display` 向 `plugin` 发起按路径请求
3. `plugin` 读取 vault 中对应 markdown 文件
4. 通过 `core` 定向返回给该 `display`
5. `display` 将 `notes panel` 切换为该文档内容

### 3. 推荐同步模式

采用**请求式拉取**，不采用预同步缓存全部关联文档。

理由：

- 文档数量不可控，预同步成本高
- 用户通常只会查看少量关联文档
- 请求式更符合当前 `plugin -> core -> display` 的轻量转发模型
- 可以避免移动端缓存一致性问题

### 4. 新增消息设计

#### display -> core -> plugin

新增消息：

```ts
{
  type: "note:request",
  payload: {
    path: string
  }
}
```

推荐在 `core` 内补充请求来源 displayId，用于后续定向返回。

#### plugin -> core -> display

复用或扩展 `note:update`，建议统一为：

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

如果存在 `targetDisplayId`，则 `core` 仅向对应 display 返回；
否则保留原有广播行为。

### 5. 三端职责划分

#### display

- 将任务引用渲染为可点击按钮
- 点击后发出 `note:request`
- 在请求期间为 `notes panel` 显示加载态
- 收到返回后，直接切换 `notes panel` 的当前内容

#### plugin

- 新增“按路径推送文档”能力
- 收到 `note:request` 后：
  - 校验 path 是否存在
  - 校验是否为 markdown 文件
  - 读取内容
  - 返回 `note:update`

建议新增独立方法，例如：

- `pushNoteByPath(path, targetDisplayId?)`

避免与“推送当前编辑器笔记”逻辑混用。

#### core

- 新增 `note:request` 分支
- 将请求转发给 producer/plugin
- 支持 `note:update` 的定向返回

### 6. Notes Panel 状态设计

建议 `display` 中为笔记卡片维护独立状态：

```ts
type ActiveNote = {
  path: string
  title: string
  content: string
  blocks: NoteBlock[]
}
```

并维护：

```ts
noteStatus: "idle" | "loading" | "error"
```

收益：

- 便于展示当前文档标题
- 便于处理加载中与失败态
- 不会把 `notes panel` 仅限为“最后一次推送的匿名内容”

### 7. 体验细节建议

建议补充以下交互细节：

- 当前正在展示的关联文档，在任务引用按钮上高亮
- 点击同一路径时不重复请求，除非主动刷新
- 请求失败时，`notes panel` 保留当前内容并展示错误提示
- 多个 display 同时在线时，文档切换只影响发起点击的那个 display

---

## 三、建议实施顺序

### 第一步：稳定任务 ID

目标：

- markdown 持久化 `id`
- `plugin` 和 `display` 都解析 `id`
- `kanban:task-update` 仅按 `taskId` 回写

完成后，第一个需求基本闭环。

### 第二步：打通按路径请求笔记链路

目标：

- 新增 `note:request`
- `core` 支持定向 `note:update`
- `plugin` 支持按 path 读取并回推文档
- `display` 支持点击任务引用后切换 `notes panel`

完成后，第二个需求基本闭环。

### 第三步：补体验与容错

目标：

- loading/error 状态
- 当前文档高亮
- 同文档点击防重复请求
- 兼容旧待办文件自动补 ID

---

## 四、验收标准

### 待办同步

- 顶层任务在 `display` 勾选完成后，可稳定回写 `plugin`
- 子任务在 `display` 勾选完成后，可稳定回写 `plugin`
- 同名任务在 `display` 勾选完成后，不会误改另一条任务
- 重排任务顺序后，完成状态回写仍然准确
- 断线重连后，待办展示与完成状态仍可正常同步

### 关联文档

- 任务中的关联文档在 `display` 中可点击
- 点击后，`notes panel` 能切换到对应文档内容
- 多个 display 在线时，仅当前点击设备切换文档内容
- 文档不存在或读取失败时，界面有明确反馈

---

## 五、当前状态

`v1.1.0` 方案已完成实现并经过联调验证，当前状态如下：

- 稳定任务 ID 已落地到 `plugin / core / display`
- 旧格式待办文件首次加载后可自动补写 `id`
- `display` 勾选顶层任务、子任务、重名任务均可按 `taskId` 回写
- `display` 点击任务关联文档后可直接切换 `notes panel`
- 文档不存在或读取失败时可进入错误态
- 竖屏模式下点击关联文档会自动切到 `notes panel`

## 六、联调结论

本轮已完成的联调重点：

- 父任务完成状态仅作用当前任务行，不再造成子任务“视觉上一起完成”的误导
- 关联文档按钮点击链路已打通，点击后可直接查看对应文档内容
- `test-vault` 已补充旧格式迁移样例，可用于后续回归测试
