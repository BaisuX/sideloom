# Sideloom v1.1.0 Release Notes

## 版本主题

v1.1.0 聚焦两项改进：

1. 待办完成状态同步改为基于稳定任务 ID，覆盖子任务和重名任务。
2. display 点击任务中的关联文档后，notes panel 直接切换到对应文档内容。

---

## 已实现内容

### 1. 稳定任务 ID

- `plugin` 为新建任务和子任务生成稳定 `id`
- 任务写回 markdown 时持久化 `id:<stable-id>`
- `display` 解析并回传 `taskId`
- `plugin` 回写完成状态时优先按 `taskId` 命中

### 2. 旧格式兼容

- 旧任务文件没有 `id:` 时仍可读取
- `plugin` 首次加载旧文件后会自动补写稳定 ID
- `display` 对旧内容仍可展示，兼容过渡期数据

### 3. 关联文档直达 notes panel

- `display` 将任务中的文档引用渲染为可点击按钮
- 点击后发送 `note:request`
- `core` 将请求定向转发给 `plugin`
- `plugin` 按路径读取 Obsidian 文档并定向返回
- `display` 收到返回后直接切换 notes panel

### 4. 错误与体验补强

- 同一篇已激活文档不重复请求
- 文档路径统一按无扩展名处理，兼容 `[[note]]` 与 `note.md`
- 文档不存在或读取失败时，display 可进入错误态

---

## 协议变化

### 新增

- `note:request`
- `note:error`

### 调整

- `kanban:task-update` 以 `taskId` 作为唯一回写依据
- `note:sync` / `note:update` 支持 `targetDisplayId`

---

## 验收建议

1. 使用 `test-vault/40-输入输出/40-日常记录/待办清单/sideloom-tasks-v1.1.0-legacy.md` 验证旧格式迁移。
2. 在 display 勾选重名任务、重名子任务，确认 plugin 回写准确。
3. 点击任务中的关联文档，确认 notes panel 直接切换。
4. 在双 display 在线时验证文档切换仅影响当前设备。

---

## 当前状态

- `plugin` build 通过
- `core` build 通过
- `display` build 通过
- `display/dist/` 与 `plugin/main.js` 已更新
