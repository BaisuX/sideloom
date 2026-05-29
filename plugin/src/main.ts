import { Plugin } from "obsidian";
import { DashboardView, VIEW_TYPE_SIDELOOM } from "./view";

export default class SideloomPlugin extends Plugin {
  async onload() {
    this.registerView(
      VIEW_TYPE_SIDELOOM,
      (leaf) => new DashboardView(leaf, this)
    );

    this.addRibbonIcon("columns", "打开 Sideloom", () => {
      this.activateView();
    });

    this.addCommand({
      id: "open-sideloom-dashboard",
      name: "打开仪表盘",
      callback: () => this.activateView(),
    });

    this.app.workspace.onLayoutReady(() => {
      this.activateView();
    });
  }

  async activateView() {
    const { workspace } = this.app;

    const existing = workspace.getLeavesOfType(VIEW_TYPE_SIDELOOM);
    if (existing.length > 0) {
      workspace.revealLeaf(existing[0]);
      return;
    }

    const leaf = workspace.getLeaf(true);
    if (leaf) {
      await leaf.setViewState({ type: VIEW_TYPE_SIDELOOM, active: true });
      workspace.revealLeaf(leaf);
    }
  }

  onunload() {}
}

module.exports = SideloomPlugin;