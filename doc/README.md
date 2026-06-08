# Sideloom 设计文档

> 当前文档基线：Plugin `v1.1.0`。本版完成知识库首页精简、PARA 演示仓库、二层子任务、待办关联文档短标签与相关文档同步。

## 文档索引

### 设计与协议

| 文档 | 说明 |
|------|------|
| [simplified-design.md](./simplified-design.md) | **核心设计**：模型、协议、存储、交互流 |
| [core-architecture.md](./core-architecture.md) | Core 架构：目录结构、数据模型、API、WebSocket 协议 |
| [core-launcher-design.md](./core-launcher-design.md) | **Core 启动器设计**：插件 spawn Core 子进程、autoStart/keepAlive |
| [specs/](./specs/) | 设计 spec 目录：按日期命名的功能设计稿（调试面板等）|

### 进度与使用

| 文档 | 说明 |
|------|------|
| [implementation-roadmap.md](./implementation-roadmap.md) | **实现路线图**：3 步已全部完成，高优先级改进已全部完成，含验证链路 |
| [specs/2026-06-02-roadmap-snapshot.md](./specs/2026-06-02-roadmap-snapshot.md) | **待办与排期快照**：全量未开发项汇总 + Sprint 排期 + 依赖图 |
| [plugin-development.md](./plugin-development.md) | 插件开发进度、功能说明、变更记录 |
| [display-features.md](./display-features.md) | **Display 功能盘点**：配对页、仪表盘、Dock 栏、布局、调试控制台 |
| [usage.md](./usage.md) | **使用说明**：启动步骤、日常使用、故障排查 |
| [known-issues.md](./known-issues.md) | **已知问题与排查笔记**：已定位的 bug、根因、验证方法、修复方向 |
| [../docs/display-stability-issues.md](../docs/display-stability-issues.md) | **Display 稳定性记录**：扫码、调试、WS、Wake Lock、局域网扫描修复汇总 |
| [../docs/qr-scanner-issue-analysis.md](../docs/qr-scanner-issue-analysis.md) | **扫码专项分析**：旧 qr-scanner 问题、当前 jsQR 管线与回归清单 |

### 打包与发布

| 文档 | 说明 |
|------|------|
| [apk-packaging.md](./apk-packaging.md) | **HBuilderX APK 打包指南**：dist 部署、manifest 权限、调试 |
| [release-guide.md](./release-guide.md) | **发布流程**：版本号、tag、changelog |

## 技术栈

| 模块 | 运行时 | 语言 | 打包 |
|------|--------|------|------|
| Core | Node.js | TypeScript | tsx / tsc |
| Plugin | Obsidian API | TypeScript | esbuild |
| Display | 浏览器 | React 19 + TypeScript | Vite 6 |

## 项目结构

```
sideloom/
├── core/          # 后端中转服务 (WebSocket Hub)
├── plugin/        # Obsidian 插件
├── display/       # 手机展示 SPA (React)
├── test-vault/    # Obsidian 测试仓库
└── doc/           # 设计文档
```

## 已归档（旧版设计，仅供参考）

| 文档 | 替代 |
|------|------|
| domain-model.md | → simplified-design.md |
| client-model.md | → simplified-design.md |
| event-model.md | → simplified-design.md |
| events.md | → simplified-design.md |
| protocol.md | → simplified-design.md |
