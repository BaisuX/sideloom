import { Plugin, Notice } from "obsidian";
import { DashboardView, VIEW_TYPE_SIDELOOM } from "./view";
import {
  SideloomSettingTab,
  SideloomSettings,
  DEFAULT_SETTINGS,
} from "./settings";

export default class SideloomPlugin extends Plugin {
  settings!: SideloomSettings;
  ws: WebSocket | null = null;
  coreConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = 1000;
  private static readonly MAX_RECONNECT_DELAY = 30000;
  onlineDisplays: Map<string, string> = new Map();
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
    const observer = new MutationObserver(() => {
      this.sendThemeUpdate();
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    this.app.workspace.onLayoutReady(() => {
      this.activateView();
      if (this.settings.coreUrl) {
        this.connectCore();
      }
    });
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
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
    if (this.ws) {
      this.disconnectCore();
    }

    const url = this.settings.coreUrl || "ws://localhost:30001/ws";

    if (!this.settings.coreToken) {
      this.registerToCore(url);
      return;
    }

    this.doConnect(`${url}?token=${this.settings.coreToken}`);
  }

  private async registerToCore(wsBaseUrl: string) {
    const httpBase = wsBaseUrl.replace(/^ws/, "http").replace(/\/ws$/, "");

    try {
      const codeResp = await fetch(`${httpBase}/api/pairing-code`);
      if (!codeResp.ok) {
        new Notice("Sideloom: 无法连接 Core，请确认 Core 已启动");
        this.scheduleReconnect();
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
        this.scheduleReconnect();
        return;
      }

      const { token } = await pairResp.json();
      this.settings.coreToken = token;
      await this.saveSettings();

      this.doConnect(`${wsBaseUrl}?token=${token}`);
    } catch (e) {
      console.error("[Sideloom] Plugin: 连接 Core 失败", e);
      new Notice("Sideloom: 无法连接 Core，请确认 Core 已启动");
      this.scheduleReconnect();
    }
  }

  private doConnect(url: string) {
    try {
      this.ws = new WebSocket(url);
    } catch (e) {
      console.error("[Sideloom] Plugin: WebSocket 连接异常", e);
      new Notice("Sideloom: WebSocket 连接失败");
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.reconnectDelay = 1000;
      this.coreConnected = true;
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
      this.coreConnected = false;
      this.ws = null;
      this.refreshViewStatus();
      if (event.code === 4001) {
        this.settings.coreToken = "";
        this.saveSettings();
      }
      this.scheduleReconnect();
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
    }
  }

  disconnectCore() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectDelay = 1000;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.coreConnected = false;
    this.onlineDisplays.clear();
    this.refreshViewStatus();
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, SideloomPlugin.MAX_RECONNECT_DELAY);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.ws && this.settings.coreUrl) {
        this.connectCore();
      }
    }, delay);
  }

  private refreshViewStatus() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_SIDELOOM);
    for (const leaf of leaves) {
      const view = leaf.view as DashboardView;
      view.updateDeviceStatus();
    }
  }

  sendKanbanSync(name: string, content: string, targetDisplayId?: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({
      type: "kanban:sync",
      payload: { name, content, targetDisplayId },
    }));
  }

  sendNoteSync(title: string, content: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({
      type: "note:sync",
      payload: { title, content },
    }));
  }

  async handleTaskUpdate(payload: { listName: string; label: string; done: boolean; completedAt?: string }) {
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
    if (this.themeObserver) this.themeObserver.disconnect();
  }
}
