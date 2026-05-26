import type { Plugin } from "obsidian";
import { pushContent } from "./api.js";

export function registerCommands(plugin: Plugin) {
  plugin.addCommand({
    id: "sideloom-push-current-note",
    name: "Sideloom: Push current note",
    editorCallback: async (editor) => {
      const content = editor.getValue();
      if (!content) {
        console.warn("[Sideloom] No content to push");
        return;
      }
      await pushContent(content);
    },
  });
}