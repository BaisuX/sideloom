---
change-id: build-adapter-mvp
---

# Design: build-adapter-mvp

## Architecture

三个独立 Adapter，均调用 Core REST API：

```
adapters/
├── obsidian/            # Obsidian 插件
│   ├── src/
│   │   ├── main.ts      # 插件入口
│   │   ├── api.ts       # Core API 客户端
│   │   └── commands.ts  # 命令注册
│   ├── manifest.json
│   └── package.json
├── cli/                 # CLI 工具
│   ├── src/
│   │   ├── main.ts      # CLI 入口
│   │   └── api.ts       # Core API 客户端
│   └── package.json
└── mcp/                 # MCP Server
    ├── src/
    │   ├── server.ts    # MCP Server 入口
    │   └── tools.ts     # Tool 定义
    └── package.json
```

## Key Decisions

1. **共享 API 客户端**：提取 `@sideloom/api-client` 或直接内联简单 fetch 封装。
2. **Obsidian 插件最小化**：仅实现一键推送当前笔记片段，不做 UI 配置。
3. **CLI 最小化**：`sideloom push <content>` 单命令。
4. **MCP Server 使用 @modelcontextprotocol/sdk**：实现 Tools + Resources。
5. **source.type 分离**：Obsidian=`obsidian`，CLI=`cli`，MCP=`mcp`。
6. **MCP cancel_operation Tool**：支持取消进行中的长任务操作，映射到 `operation.cancelled` 事件。

## Validation

- Obsidian 一键推送 → Core → Display 收到
- CLI push → Core → Display 收到
- MCP push_content → Core → Display 收到
- 三种来源产生相同领域事件类型，仅 source.type 不同
