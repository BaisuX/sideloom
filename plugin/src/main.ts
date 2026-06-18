import { Plugin, Notice } from "obsidian";
import { DashboardView, VIEW_TYPE_SIDELOOM } from "./view";
import {
  SideloomSettingTab,
  SideloomSettings,
  DEFAULT_SETTINGS,
} from "./settings";
import { CoreLauncher } from "./core-launcher";
import { mergeDashboardSettings } from "./dashboard-config";

export default class SideloomPlugin extends Plugin {
  settings!: SideloomSettings;
  ws: WebSocket | null = null;
  coreConnected = false;
  connectionFailed = false;
  onlineDisplays: Map<string, string> = new Map();
  coreLauncher: CoreLauncher = new CoreLauncher();
  private themeObserver: MutationObserver | null = null;

  async onload() {
    await this.loadSettings();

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

    this.addSettingTab(new SideloomSettingTab(this.app, this));

    // 监听 Obsidian 主题切换
    this.themeObserver = new MutationObserver(() => {
      this.sendThemeUpdate();
    });
    this.themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    this.app.workspace.onLayoutReady(() => {
      if (!this.settings.modeSelected) {
        this.settings.modeSelected = true;
        this.settings.syncMode = false;
        this.saveSettings();
      }
      this.initSyncIfEnabled();
    });
  }

  async onModeChanged() {
    this.refreshAllViews();
    if (!this.settings.syncMode) {
      this.stopSyncRuntime();
      return;
    }
    this.initSyncIfEnabled();
  }

  private async initSyncIfEnabled() {
    if (!this.settings.syncMode) return;

    const launch = this.settings.coreLaunch;
    if (
      launch.mode === "managed" &&
      launch.autoStart &&
      launch.binaryPath &&
      this.coreLauncher.isSupported() &&
      !this.coreLauncher.isRunning()
    ) {
      const ok = await this.coreLauncher.start(launch.binaryPath);
      if (ok) {
        const ready = await this.waitForCoreReady(10000);
        if (ready && this.settings.coreUrl) {
          this.connectCore();
        }
        return;
      }
    }

    if (this.settings.coreUrl) {
      this.connectCore();
    }
  }

  private async waitForCoreReady(timeoutMs: number): Promise<boolean> {
    const httpBase = (this.settings.coreUrl || "ws://localhost:30001/ws")
      .replace(/^ws/, "http")
      .replace(/\/ws$/, "");
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const resp = await fetch(`${httpBase}/api/pairing-code`);
        if (resp.ok) return true;
      } catch {
        // ignore, retry
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    new Notice("Sideloom: Core 启动超时（10s 内未响应）");
    return false;
  }

  private stopSyncRuntime() {
    this.disconnectCore();
    if (this.coreLauncher.isRunning() && !this.settings.coreLaunch.keepAlive) {
      this.coreLauncher.stop();
    }
  }

  private refreshAllViews() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_SIDELOOM);
    for (const leaf of leaves) {
      const view = leaf.view as DashboardView;
      if (typeof (view as any).renderFull === "function") {
        (view as any).renderFull();
      }
    }
  }

  async loadSettings() {
    const data = (await this.loadData()) as Partial<SideloomSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
    this.settings.dashboard = mergeDashboardSettings(data?.dashboard);
  }

  async saveSettings() {
    await this.saveData(this.settings);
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

  connectCore() {
    if (!this.settings.syncMode) {
      new Notice("Sideloom: 请先在设置中启用协同模式");
      return;
    }
    if (this.ws) {
      this.disconnectCore();
    }
    this.connectionFailed = false;
    this.refreshViewStatus();

    const url = this.settings.coreUrl || "ws://localhost:30001/ws";

    if (!this.settings.coreToken) {
      this.registerToCore(url);
      return;
    }

    this.doConnect(`${url}?token=${this.settings.coreToken}`);
  }

  private markFailed() {
    this.connectionFailed = true;
    this.refreshViewStatus();
  }

  private async registerToCore(wsBaseUrl: string) {
    const httpBase = wsBaseUrl.replace(/^ws/, "http").replace(/\/ws$/, "");

    try {
      const codeResp = await fetch(`${httpBase}/api/pairing-code`);
      if (!codeResp.ok) {
        new Notice("Sideloom: 无法连接 Core，请确认 Core 已启动");
        this.markFailed();
        return;
      }
      const { code } = await codeResp.json();

      const pairResp = await fetch(`${httpBase}/api/clients/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairingToken: code,
          name: "Obsidian",
          role: "producer",
        }),
      });

      if (!pairResp.ok) {
        const err = await pairResp.json();
        new Notice(`Sideloom: 配对失败 - ${err.error}`);
        this.markFailed();
        return;
      }

      const { token } = await pairResp.json();
      this.settings.coreToken = token;
      await this.saveSettings();

      this.doConnect(`${wsBaseUrl}?token=${token}`);
    } catch (e) {
      console.error("[Sideloom] Plugin: 连接 Core 失败", e);
      new Notice("Sideloom: 无法连接 Core，请确认 Core 已启动");
      this.markFailed();
    }
  }

  private doConnect(url: string) {
    try {
      this.ws = new WebSocket(url);
    } catch (e) {
      console.error("[Sideloom] Plugin: WebSocket 连接异常", e);
      new Notice("Sideloom: WebSocket 连接失败");
      this.markFailed();
      return;
    }

    this.ws.onopen = () => {
      this.coreConnected = true;
      this.connectionFailed = false;
      this.refreshViewStatus();
      this.sendThemeUpdate();
      this.pushAllTaskFiles();
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.handleMessage(msg);
      } catch (e) {
        console.error("[Sideloom] Plugin: 消息 JSON 解析失败", e);
      }
    };

    this.ws.onclose = (event) => {
      const wasConnected = this.coreConnected;
      this.coreConnected = false;
      this.ws = null;
      if (event.code === 4001) {
        this.settings.coreToken = "";
        this.saveSettings();
      }
      if (!wasConnected) {
        this.markFailed();
      } else {
        new Notice("Sideloom: 与 Core 的连接已断开");
        this.markFailed();
      }
    };

    this.ws.onerror = () => {
      // close will fire next
    };
  }

  private handleMessage(msg: { type: string; payload: any }) {
    switch (msg.type) {
      case "device:online": {
        const { clientId, name, role } = msg.payload;
        if (role === "display") {
          this.onlineDisplays.set(clientId, name);
          this.refreshViewStatus();
        }
        break;
      }
      case "device:offline": {
        const { clientId, role } = msg.payload;
        if (role === "display") {
          this.onlineDisplays.delete(clientId);
          this.refreshViewStatus();
        }
        break;
      }
      case "sync:status": {
        if (msg.payload.status === "delivered") {
          // silently acknowledge
        } else {
          new Notice(`Sideloom: 推送失败 - ${msg.payload.reason || "未知原因"}`);
        }
        break;
      }
      case "kanban:task-update": {
        this.handleTaskUpdate(msg.payload);
        break;
      }
      case "note:request": {
        this.pushNoteByPath(msg.payload.path, msg.payload.targetDisplayId);
        break;
      }
    }
  }

  disconnectCore() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.coreConnected = false;
    this.connectionFailed = false;
    this.onlineDisplays.clear();
    this.refreshViewStatus();
  }

  private refreshViewStatus() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_SIDELOOM);
    for (const leaf of leaves) {
      const view = leaf.view as DashboardView;
      view.updateDeviceStatus();
    }
  }

  sendKanbanSync(name: string, content: string, targetDisplayId?: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    console.log("[Sideloom] Plugin: sendKanbanSync", { name, contentLength: content.length, targetDisplayId });
    this.ws.send(JSON.stringify({
      type: "kanban:sync",
      payload: { name, content, targetDisplayId },
    }));
    return true;
  }

  sendNoteSync(title: string, content: string, path?: string, targetDisplayId?: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    console.log("[Sideloom] Plugin: sendNoteSync", { title, path, contentLength: content.length, targetDisplayId });
    this.ws.send(JSON.stringify({
      type: "note:sync",
      payload: { title, path, content, targetDisplayId },
    }));
    return true;
  }

  sendNoteError(path: string, message: string, targetDisplayId?: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({
      type: "note:error",
      payload: { path, message, targetDisplayId },
    }));
    return true;
  }

  async pushNoteByPath(path: string, targetDisplayId?: string) {
    if (!path) return;
    const normalizedPath = String(path).trim().replace(/\\/g, "/").replace(/\.md$/i, "");
    const vaultPath = `${normalizedPath}.md`;
    try {
      const file = this.app.vault.getAbstractFileByPath(vaultPath);
      if (!file) {
        this.sendNoteError(normalizedPath, "note_not_found", targetDisplayId);
        new Notice(`Sideloom: 未找到文档 ${vaultPath}`);
        return;
      }
      const content = await this.app.vault.adapter.read(vaultPath);
      const title = normalizedPath.split("/").pop() || normalizedPath;
      this.sendNoteSync(title, content, normalizedPath, targetDisplayId);
    } catch (e) {
      console.error("[Sideloom] Plugin: pushNoteByPath failed", e);
      this.sendNoteError(normalizedPath, "note_read_failed", targetDisplayId);
      new Notice("Sideloom: 推送关联文档失败");
    }
  }

  async handleTaskUpdate(payload: { listName: string; taskId?: string; label?: string; done: boolean; completedAt?: string }) {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_SIDELOOM);
    for (const leaf of leaves) {
      const view = leaf.view as DashboardView;
      view.applyTaskUpdate(payload);
    }
  }

  pushAllTaskFiles() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_SIDELOOM);
    for (const leaf of leaves) {
      const view = leaf.view as DashboardView;
      view.pushAllFiles();
    }
  }

  sendThemeUpdate() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const isDark = document.body.classList.contains("theme-dark");

    // 获取 Obsidian 主题 CSS 变量
    const style = getComputedStyle(document.body);
    const theme = {
      mode: isDark ? "dark" : "light",
      colors: {
        bg: style.getPropertyValue("--background-primary").trim(),
        bgSecondary: style.getPropertyValue("--background-secondary").trim(),
        border: style.getPropertyValue("--background-modifier-border").trim(),
        textNormal: style.getPropertyValue("--text-normal").trim(),
        textMuted: style.getPropertyValue("--text-muted").trim(),
        textFaint: style.getPropertyValue("--text-faint").trim(),
        accent: style.getPropertyValue("--interactive-accent").trim(),
      },
    };
    this.ws.send(JSON.stringify({
      type: "theme:update",
      payload: theme,
    }));
  }

  onunload() {
    this.disconnectCore();
    if (this.coreLauncher.isRunning() && !this.settings.coreLaunch.keepAlive) {
      this.coreLauncher.stop();
    }
    if (this.themeObserver) this.themeObserver.disconnect();
  }
}

