import { createClient } from "@sideloom/api-client";

const client = createClient();

export async function pushContent(content: string): Promise<void> {
  try {
    const result = await client.pushContent({
      content,
      sourceType: "obsidian",
    });
    console.log("[Sideloom] Pushed:", result);
  } catch (err) {
    console.error("[Sideloom] Push failed:", err);
  }
}