import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { SideloomClient } from "@sideloom/api-client";

export function registerTools(server: McpServer, client: SideloomClient) {
  server.registerTool(
    "list_devices",
    {
      description: "列出所有已配对的 Display 设备",
    },
    async () => {
      const devices = await client.listDevices();
      return {
        content: [{ type: "text" as const, text: JSON.stringify(devices, null, 2) }],
      };
    },
  );

  server.registerTool(
    "list_kanbans",
    {
      description: "列出所有看板",
    },
    async () => {
      const kanbans = await client.listKanbans();
      return {
        content: [{ type: "text" as const, text: JSON.stringify(kanbans, null, 2) }],
      };
    },
  );

  server.registerTool(
    "create_kanban",
    {
      description: "创建新看板",
      inputSchema: {
        name: z.string().describe("看板名称"),
        type: z.string().optional().describe("看板类型: schedule, task, note, custom"),
        content: z.string().optional().describe("初始内容"),
      },
    },
    async ({ name, type, content }) => {
      const kanban = await client.createKanban({ name, type, content });
      return {
        content: [{ type: "text", text: JSON.stringify(kanban, null, 2) }],
      };
    },
  );

  server.registerTool(
    "update_kanban",
    {
      description: "更新已有看板",
      inputSchema: {
        id: z.string().describe("看板 ID"),
        name: z.string().optional().describe("新名称"),
        content: z.string().optional().describe("新内容"),
        type: z.string().optional().describe("新类型"),
      },
    },
    async ({ id, name, content, type }) => {
      const kanban = await client.updateKanban(id, { name, content, type });
      return {
        content: [{ type: "text", text: JSON.stringify(kanban, null, 2) }],
      };
    },
  );

  server.registerTool(
    "push_kanban",
    {
      description: "推送已有看板到 Display",
      inputSchema: {
        kanbanId: z.string().describe("看板 ID"),
        correlationId: z.string().optional().describe("关联 ID"),
      },
    },
    async ({ kanbanId, correlationId }) => {
      const result = await client.pushKanban(kanbanId, { correlationId });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.registerTool(
    "push_content",
    {
      description: "推送内容到 Display",
      inputSchema: {
        content: z.string().describe("推送内容"),
        kanbanId: z.string().optional().describe("目标看板 ID"),
        correlationId: z.string().optional().describe("关联 ID"),
      },
    },
    async ({ content, kanbanId, correlationId }) => {
      const result = await client.pushContent({
        content,
        kanbanId,
        sourceType: "mcp",
        correlationId,
      });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_delivery_status",
    {
      description: "查询推送投递状态",
      inputSchema: {
        pushRecordId: z.string().describe("推送记录 ID"),
      },
    },
    async ({ pushRecordId }) => {
      const status = await client.getDeliveryStatus(pushRecordId);
      return {
        content: [{ type: "text", text: JSON.stringify(status, null, 2) }],
      };
    },
  );

  server.registerTool(
    "cancel_operation",
    {
      description: "取消进行中的操作（映射到 operation.cancelled 事件）",
      inputSchema: {
        operationId: z.string().describe("操作 ID"),
      },
    },
    async ({ operationId }) => {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                event: "operation.cancelled",
                operationId,
                status: "cancelled",
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );
}