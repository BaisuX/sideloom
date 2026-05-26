import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SideloomClient } from "@sideloom/api-client";

function asString(v: string | string[]): string {
  return Array.isArray(v) ? v[0] : v;
}

export function registerResources(server: McpServer, client: SideloomClient) {
  server.registerResource(
    "devices",
    "sideloom://devices",
    { description: "所有已配对 Display 设备列表", mimeType: "application/json" },
    async () => {
      const devices = await client.listDevices();
      return { contents: [{ uri: "sideloom://devices", mimeType: "application/json", text: JSON.stringify(devices, null, 2) }] };
    },
  );

  server.registerResource(
    "device-by-id",
    new ResourceTemplate("sideloom://devices/{id}", { list: undefined }),
    { description: "指定设备详情", mimeType: "application/json" },
    async (_uri, variables) => {
      const id = asString(variables.id);
      const devices = await client.listDevices();
      const device = devices.find((d) => d.id === id);
      if (!device) {
        return { contents: [{ uri: `sideloom://devices/${id}`, mimeType: "application/json", text: JSON.stringify({ error: "not found" }) }] };
      }
      return { contents: [{ uri: `sideloom://devices/${id}`, mimeType: "application/json", text: JSON.stringify(device, null, 2) }] };
    },
  );

  server.registerResource(
    "kanbans",
    "sideloom://kanbans",
    { description: "所有看板列表", mimeType: "application/json" },
    async () => {
      const kanbans = await client.listKanbans();
      return { contents: [{ uri: "sideloom://kanbans", mimeType: "application/json", text: JSON.stringify(kanbans, null, 2) }] };
    },
  );

  server.registerResource(
    "kanban-by-id",
    new ResourceTemplate("sideloom://kanbans/{id}", { list: undefined }),
    { description: "指定看板详情", mimeType: "application/json" },
    async (_uri, variables) => {
      const id = asString(variables.id);
      const kanbans = await client.listKanbans();
      const kanban = kanbans.find((k) => k.id === id);
      if (!kanban) {
        return { contents: [{ uri: `sideloom://kanbans/${id}`, mimeType: "application/json", text: JSON.stringify({ error: "not found" }) }] };
      }
      return { contents: [{ uri: `sideloom://kanbans/${id}`, mimeType: "application/json", text: JSON.stringify(kanban, null, 2) }] };
    },
  );

  server.registerResource(
    "push-records-by-id",
    new ResourceTemplate("sideloom://push-records/{id}", { list: undefined }),
    { description: "推送记录详情", mimeType: "application/json" },
    async (_uri, variables) => {
      const id = asString(variables.id);
      const result = await client.getDeliveryStatus(id);
      return { contents: [{ uri: `sideloom://push-records/${id}`, mimeType: "application/json", text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.registerResource(
    "snapshots-latest",
    new ResourceTemplate("sideloom://snapshots/{displayId}/{kanbanId}/latest", { list: undefined }),
    { description: "指定 Display 上指定看板的最新快照", mimeType: "application/json" },
    async (_uri, variables) => {
      const displayId = asString(variables.displayId);
      const kanbanId = asString(variables.kanbanId);
      const snapshot = {
        displayId,
        kanbanId,
        tag: "latest",
        timestamp: new Date().toISOString(),
      };
      return { contents: [{ uri: `sideloom://snapshots/${displayId}/${kanbanId}/latest`, mimeType: "application/json", text: JSON.stringify(snapshot, null, 2) }] };
    },
  );
}