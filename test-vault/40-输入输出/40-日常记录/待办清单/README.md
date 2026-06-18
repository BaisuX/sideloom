# 待办清单

Sideloom 插件的 Markdown 任务文件保存在这里。

## 清单

- [[sideloom-tasks|主清单]]
- [[sideloom-tasks-工作|工作]]
- [[sideloom-tasks-学习|学习]]
- [[sideloom-tasks-v1.1.0-legacy|v1.1.0 旧格式迁移样例]]
- [[sideloom-tasks-archive|归档]]

## 格式

```markdown
- [ ] 任务内容 | priority:high | due:2026-06-08
```

## v1.1.0 验收说明

`sideloom-tasks-v1.1.0-legacy.md` 保留旧格式任务样例，故意不带 `id:`，用于验证：

- 插件首次加载后的稳定任务 ID 自动补写
- 重名任务与重名子任务的完成状态回写
- 点击任务关联文档后 display 的 notes panel 切换
