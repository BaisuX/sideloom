#!/usr/bin/env node
import os from "node:os";
import { createClient } from "@sideloom/api-client";

const cmd = process.argv[2];
const sub = process.argv[3];

const sourceId = os.hostname();

async function main() {
  const client = createClient();

  switch (cmd) {
    case "push": {
      if (!sub) {
        console.error("Usage: sideloom push <content>");
        process.exit(1);
      }
      const content = process.argv.slice(3).join(" ");
      const result = await client.pushContent({
        content,
        sourceType: "cli",
        sourceId,
      });
      console.log(JSON.stringify(result));
      break;
    }
    case "kanbans": {
      if (sub !== "list") {
        console.error("Usage: sideloom kanbans list");
        process.exit(1);
      }
      const kanbans = await client.listKanbans();
      console.log(JSON.stringify(kanbans, null, 2));
      break;
    }
    case "devices": {
      if (sub !== "list") {
        console.error("Usage: sideloom devices list");
        process.exit(1);
      }
      const devices = await client.listDevices();
      console.log(JSON.stringify(devices, null, 2));
      break;
    }
    default: {
      console.error(`Unknown command: ${cmd}`);
      console.error("Available: sideloom push <content> | sideloom kanbans list | sideloom devices list");
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});