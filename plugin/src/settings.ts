import { PluginSettingTab, Setting, FuzzySuggestModal, App } from "obsidian";
import type SideloomPlugin from "./main";
import {
  DEFAULT_DASHBOARD_SETTINGS,
  DashboardLink,
  DashboardSection,
  DashboardSettings,
  PARA_DASHBOARD_PRESET,
} from "./dashboard-config";

export interface QuickActionConfig {
  templateFile: string;
  outputFolder: string;
  fileNameFormat: string;
}

export interface CoreLaunchConfig {
  mode: "manual" | "managed";
  binaryPath: string;
  autoStart: boolean;
  keepAlive: boolean;
}

export interface SideloomSettings {
  dailyNote: QuickActionConfig;
  newNote: QuickActionConfig;
  idea: QuickActionConfig;
  taskOutputFolder: string;
  modeSelected: boolean;
  syncMode: boolean;
  coreLaunch: CoreLaunchConfig;
  coreUrl: string;
  coreToken: string;
  displayUrl: string;
  dashboard: DashboardSettings;
}

export const DEFAULT_SETTINGS: SideloomSettings = {
  dailyNote: {
    templateFile: "",
    outputFolder: "",
    fileNameFormat: "daily-{{date}}",
  },
  newNote: {
    templateFile: "",
    outputFolder: "",
    fileNameFormat: "note-{{date}}",
  },
  idea: {
    templateFile: "",
    outputFolder: "",
    fileNameFormat: "idea-{{date}}",
  },
  taskOutputFolder: "",
  modeSelected: false,
  syncMode: false,
  coreLaunch: {
    mode: "manual",
    binaryPath: "",
    autoStart: false,
    keepAlive: false,
  },
  coreUrl: "ws://localhost:30001/ws",
  coreToken: "",
  displayUrl: "http://localhost:30002",
  dashboard: DEFAULT_DASHBOARD_SETTINGS,
};

export function resolveFileName(format: string): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, "");
  const datetime =
    date +
    String(now.getHours()).padStart(2, "0") +
    String(now.getMinutes()).padStart(2, "0") +
    String(now.getSeconds()).padStart(2, "0");

  const YYYY = String(now.getFullYear());
  const YY = YYYY.slice(2);
  const MM = String(now.getMonth() + 1).padStart(2, "0");
  const DD = String(now.getDate()).padStart(2, "0");
  const HH = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const days = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const dddd = days[now.getDay()];

  return format
    .replace(/YYYY/g, YYYY)
    .replace(/YY/g, YY)
    .replace(/MM/g, MM)
    .replace(/DD/g, DD)
    .replace(/HH/g, HH)
    .replace(/mm/g, mi)
    .replace(/ss/g, ss)
    .replace(/dddd/g, dddd)
    .replace(/\{\{datetime\}\}/g, datetime)
    .replace(/\{\{date\}\}/g, date);
}

class FileSuggestModal extends FuzzySuggestModal<string> {
  private onSelect: (value: string) => void;

  constructor(app: App, onSelect: (value: string) => void) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("搜索 Markdown 文件...");
  }

  getItems(): string[] {
    return this.app.vault
      .getFiles()
      .filter((f) => f.extension === "md")
      .map((f) => f.path);
  }

  getItemText(item: string): string {
    return item;
  }

  onChooseItem(item: string): void {
    this.onSelect(item);
  }
}

class FolderSuggestModal extends FuzzySuggestModal<string> {
  private onSelect: (value: string) => void;

  constructor(app: App, onSelect: (value: string) => void) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("搜索文件夹...");
  }

  getItems(): string[] {
    const folders = new Set<string>();
    folders.add("");
    for (const file of this.app.vault.getFiles()) {
      const dir = file.parent?.path || "";
      if (dir) folders.add(dir);
    }
    return Array.from(folders).sort();
  }

  getItemText(item: string): string {
    return item || "(仓库根目录)";
  }

  onChooseItem(item: string): void {
    this.onSelect(item);
  }
}

export class SideloomSettingTab extends PluginSettingTab {
  private plugin: SideloomPlugin;
  private unsubscribeLauncher: (() => void) | null = null;
  private refreshTimer: number | null = null;

  constructor(app: App, plugin: SideloomPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  hide(): void {
    if (this.unsubscribeLauncher) {
      this.unsubscribeLauncher();
      this.unsubscribeLauncher = null;
    }
    if (this.refreshTimer !== null) {
      window.clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private scheduleRefresh() {
    if (this.refreshTimer !== null) return;
    this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = null;
      if (this.plugin.settings.syncMode) {
        this.display();
      }
    }, 300);
  }

  display(): void {
    // 先解绑旧订阅
    if (this.unsubscribeLauncher) {
      this.unsubscribeLauncher();
      this.unsubscribeLauncher = null;
    }
    // 订阅 launcher 状态变化以自动刷新（节流 300ms）
    this.unsubscribeLauncher = this.plugin.coreLauncher.onChange(() => {
      this.scheduleRefresh();
    });

    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h3", { text: "Sideloom 设置" });

    this.buildQuickActionSection(containerEl, "每日笔记", this.plugin.settings.dailyNote);
    if (this.isDailyNotePluginEnabled()) {
      new Setting(containerEl)
        .setName("")
        .setDesc("从 Obsidian 核心「日记」插件读取配置，覆盖上方模板文件和输出目录。")
        .addButton((btn) =>
          btn.setButtonText("导入日记设置").onClick(() => {
            this.importDailyNoteSettings();
            this.display();
          })
        );
    }
    this.buildQuickActionSection(containerEl, "新笔记", this.plugin.settings.newNote);
    this.buildQuickActionSection(containerEl, "灵感", this.plugin.settings.idea);

    const taskSection = containerEl.createDiv("sl-setting-section");
    taskSection.createEl("h4", { text: "待办清单", cls: "sl-setting-heading" });

    new Setting(taskSection)
      .setName("输出目录")
      .setDesc("待办清单文件（sideloom-tasks*.md）存放的目录。留空则保存在仓库根目录。")
      .addText((text) =>
        text
          .setPlaceholder("仓库根目录")
          .setValue(this.plugin.settings.taskOutputFolder)
          .onChange((value) => {
            this.plugin.settings.taskOutputFolder = value.trim();
            this.plugin.saveSettings();
          })
      )
      .addButton((btn) =>
        btn.setButtonText("浏览").onClick(() => {
          new FolderSuggestModal(this.app, (path) => {
            this.plugin.settings.taskOutputFolder = path;
            this.plugin.saveSettings();
            this.display();
          }).open();
        })
      );

    this.buildDashboardSection(containerEl);
    this.buildModeSection(containerEl);

    if (this.plugin.settings.syncMode) {
      this.buildCoreLaunchSection(containerEl);
      this.buildCoreConnectSection(containerEl);
    }
  }

  private buildDashboardSection(containerEl: HTMLElement) {
    const section = containerEl.createDiv("sl-setting-section");
    section.createEl("h4", { text: "知识库首页", cls: "sl-setting-heading" });

    const dashboard = this.plugin.settings.dashboard;

    new Setting(section)
      .setName("启用知识库首页")
      .setDesc("开启后在 Sideloom 面板显示项目、收件箱、知识地图和常用入口等动态首页模块。")
      .addToggle((toggle) =>
        toggle.setValue(dashboard.enabled).onChange(async (value) => {
          dashboard.enabled = value;
          await this.plugin.saveSettings();
          this.plugin.onModeChanged();
        })
      );

    new Setting(section)
      .setName("目录预设")
      .setDesc("新仓库建议保持空配置；如果你的 vault 使用 PARA 目录，可一键导入推荐路径。")
      .addButton((btn) =>
        btn.setButtonText("导入 PARA 预设").onClick(async () => {
          dashboard.inbox = { ...PARA_DASHBOARD_PRESET.inbox };
          dashboard.projects = { ...PARA_DASHBOARD_PRESET.projects };
          dashboard.knowledgeMaps = [...PARA_DASHBOARD_PRESET.knowledgeMaps];
          dashboard.reviews = [...PARA_DASHBOARD_PRESET.reviews];
          dashboard.quickLinks = [...PARA_DASHBOARD_PRESET.quickLinks];
          await this.plugin.saveSettings();
          this.plugin.onModeChanged();
          this.display();
        })
      )
      .addButton((btn) =>
        btn.setButtonText("清空入口").onClick(async () => {
          dashboard.projects.folder = "";
          dashboard.projects.indexFile = "";
          dashboard.inbox.folder = "";
          dashboard.knowledgeMaps = [];
          dashboard.reviews = [];
          dashboard.quickLinks = [];
          await this.plugin.saveSettings();
          this.plugin.onModeChanged();
          this.display();
        })
      );

    const sectionLabels: Partial<Record<DashboardSection, string>> = {
      quickCapture: "快速捕获",
      tasks: "待办清单",
      inbox: "收件箱",
      knowledgeMaps: "知识地图",
      reviews: "复盘维护",
      quickLinks: "常用入口",
    };

    for (const key of ["inbox", "knowledgeMaps", "reviews", "quickLinks"] as DashboardSection[]) {
      new Setting(section)
        .setName(`显示${sectionLabels[key] ?? key}`)
        .addToggle((toggle) =>
          toggle.setValue(dashboard.sections.includes(key)).onChange(async (value) => {
            dashboard.sections = value
              ? Array.from(new Set([...dashboard.sections, key]))
              : dashboard.sections.filter((item) => item !== key);
            await this.plugin.saveSettings();
            this.plugin.onModeChanged();
          })
        );
    }

    new Setting(section)
      .setName("收件箱目录")
      .setDesc("用于统计待整理内容，使用 vault 相对路径。")
      .addText((text) =>
        text
          .setPlaceholder("00-收件箱/00-快速记录")
          .setValue(dashboard.inbox.folder)
          .onChange(async (value) => {
            dashboard.inbox.folder = value.trim();
            await this.plugin.saveSettings();
          })
      )
      .addButton((btn) =>
        btn.setButtonText("浏览").onClick(() => {
          new FolderSuggestModal(this.app, (path) => {
            dashboard.inbox.folder = path;
            this.plugin.saveSettings();
            this.display();
          }).open();
        })
      );

    new Setting(section)
      .setName("收件箱超期天数")
      .setDesc("超过该天数未修改的收件箱文件会计入超期待整理。")
      .addText((text) =>
        text
          .setPlaceholder("7")
          .setValue(String(dashboard.inbox.staleDays))
          .onChange(async (value) => {
            dashboard.inbox.staleDays = this.parsePositiveInt(value, 7);
            await this.plugin.saveSettings();
          })
      );

    new Setting(section)
      .setName("收件箱展示数量")
      .setDesc("收件箱区最多展示的最近文件数量。")
      .addText((text) =>
        text
          .setPlaceholder("6")
          .setValue(String(dashboard.inbox.limit))
          .onChange(async (value) => {
            dashboard.inbox.limit = this.parsePositiveInt(value, 6);
            await this.plugin.saveSettings();
          })
      );

    this.buildLinkListSetting(section, "知识地图入口", dashboard.knowledgeMaps, async (links) => {
      dashboard.knowledgeMaps = links;
      await this.plugin.saveSettings();
      this.plugin.onModeChanged();
    });

    this.buildLinkListSetting(section, "复盘维护入口", dashboard.reviews, async (links) => {
      dashboard.reviews = links;
      await this.plugin.saveSettings();
      this.plugin.onModeChanged();
    });

    this.buildLinkListSetting(section, "常用入口", dashboard.quickLinks, async (links) => {
      dashboard.quickLinks = links;
      await this.plugin.saveSettings();
      this.plugin.onModeChanged();
    });
  }

  private parsePositiveInt(value: string, fallback: number): number {
    const next = Number.parseInt(value, 10);
    return Number.isFinite(next) && next > 0 ? next : fallback;
  }

  private buildLinkListSetting(
    section: HTMLElement,
    name: string,
    links: DashboardLink[],
    onChange: (links: DashboardLink[]) => Promise<void>
  ) {
    const box = section.createDiv("sl-dashboard-link-section");
    box.createDiv({ text: name, cls: "sl-dashboard-link-title" });
    box.createDiv({
      text: "每个入口包含显示名称和 vault 相对路径，可选择文件或目录。",
      cls: "sl-dashboard-link-desc",
    });

    const save = async (next: DashboardLink[]) => {
      await onChange(next);
      this.display();
    };

    if (links.length === 0) {
      box.createDiv({ text: "暂无入口，点击下方按钮添加。", cls: "sl-dashboard-link-empty" });
    }

    links.forEach((link, index) => {
      const row = box.createDiv("sl-dashboard-link-row");

      const titleInput = row.createEl("input", {
        type: "text",
        cls: "sl-dashboard-link-input sl-dashboard-link-name",
        attr: { placeholder: "名称" },
      });
      titleInput.value = link.title;
      titleInput.addEventListener("change", async () => {
        const next = [...links];
        next[index] = { ...next[index], title: titleInput.value.trim() };
        await save(next.filter((item) => item.title || item.path));
      });

      const pathInput = row.createEl("input", {
        type: "text",
        cls: "sl-dashboard-link-input sl-dashboard-link-path",
        attr: { placeholder: "vault 相对路径" },
      });
      pathInput.value = link.path;
      pathInput.addEventListener("change", async () => {
        const next = [...links];
        next[index] = { ...next[index], path: pathInput.value.trim() };
        await save(next.filter((item) => item.title || item.path));
      });

      this.createLinkRowButton(row, "文件", () => {
        new FileSuggestModal(this.app, async (path) => {
          const next = [...links];
          next[index] = { ...next[index], path };
          await save(next);
        }).open();
      });

      this.createLinkRowButton(row, "目录", () => {
        new FolderSuggestModal(this.app, async (path) => {
          const next = [...links];
          next[index] = { ...next[index], path };
          await save(next);
        }).open();
      });

      this.createLinkRowButton(row, "↑", async () => {
        if (index === 0) return;
        const next = [...links];
        [next[index - 1], next[index]] = [next[index], next[index - 1]];
        await save(next);
      }, index === 0);

      this.createLinkRowButton(row, "↓", async () => {
        if (index === links.length - 1) return;
        const next = [...links];
        [next[index], next[index + 1]] = [next[index + 1], next[index]];
        await save(next);
      }, index === links.length - 1);

      this.createLinkRowButton(row, "删除", async () => {
        await save(links.filter((_, itemIndex) => itemIndex !== index));
      }, false, true);
    });

    const addRow = box.createDiv("sl-dashboard-link-actions");
    this.createLinkRowButton(addRow, "新增入口", async () => {
      await save([...links, { title: "新入口", path: "" }]);
    });
  }

  private createLinkRowButton(
    parent: HTMLElement,
    label: string,
    onClick: () => void | Promise<void>,
    disabled = false,
    warning = false
  ) {
    const btn = parent.createEl("button", {
      text: label,
      cls: `sl-dashboard-link-btn${warning ? " is-warning" : ""}`,
    });
    btn.disabled = disabled;
    btn.addEventListener("click", async () => {
      await onClick();
    });
    return btn;
  }

  private buildModeSection(containerEl: HTMLElement) {
    const section = containerEl.createDiv("sl-setting-section");
    section.createEl("h4", { text: "使用模式", cls: "sl-setting-heading" });

    new Setting(section)
      .setName("协同模式")
      .setDesc("开启后可推送待办/笔记到手机端 Display，需要 Core 后端。关闭则仅在 Obsidian 内使用。")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.syncMode).onChange(async (value) => {
          this.plugin.settings.syncMode = value;
          this.plugin.settings.modeSelected = true;
          await this.plugin.saveSettings();
          this.plugin.onModeChanged();
          this.display();
        })
      );
  }

  private buildCoreLaunchSection(containerEl: HTMLElement) {
    const section = containerEl.createDiv("sl-setting-section");
    section.createEl("h4", { text: "Core 启动", cls: "sl-setting-heading" });

    const launch = this.plugin.settings.coreLaunch;
    const launcher = this.plugin.coreLauncher;
    const supported = launcher.isSupported();

    new Setting(section)
      .setName("启动方式")
      .setDesc("手动：自行通过命令行启动 Core；插件管理：由插件 spawn 一个 Core 可执行文件。")
      .addDropdown((dd) =>
        dd
          .addOption("manual", "手动启动")
          .addOption("managed", "插件管理")
          .setValue(launch.mode)
          .onChange(async (value) => {
            launch.mode = value as "manual" | "managed";
            await this.plugin.saveSettings();
            this.display();
          })
      );

    if (launch.mode === "managed") {
      if (!supported) {
        section.createEl("p", {
          text: "⚠️ 当前平台（移动端）不支持插件启动 Core。请在桌面端使用或切换到「手动启动」。",
          attr: { style: "color: var(--color-orange); font-size: 12px; margin: 8px 0;" },
        });
      }

      new Setting(section)
        .setName("Core 可执行文件")
        .setDesc("Core 二进制路径（绝对路径）。可在项目 Release 页下载对应平台二进制。")
        .addText((text) =>
          text
            .setPlaceholder("/path/to/sideloom-core")
            .setValue(launch.binaryPath)
            .onChange(async (value) => {
              launch.binaryPath = value.trim();
              await this.plugin.saveSettings();
            })
        );

      new Setting(section)
        .setName("加载时自动启动")
        .setDesc("插件加载（启用协同模式且 Obsidian 启动）时自动 spawn Core 进程。")
        .addToggle((toggle) =>
          toggle.setValue(launch.autoStart).onChange(async (value) => {
            launch.autoStart = value;
            await this.plugin.saveSettings();
          })
        );

      new Setting(section)
        .setName("退出时保持运行")
        .setDesc("Obsidian 关闭或插件禁用时不杀掉 Core 进程（默认 kill）。")
        .addToggle((toggle) =>
          toggle.setValue(launch.keepAlive).onChange(async (value) => {
            launch.keepAlive = value;
            await this.plugin.saveSettings();
          })
        );

      const status = launcher.getStatus();
      const pid = launcher.getPid();
      const statusLabel: Record<string, string> = {
        stopped: "已停止",
        starting: "启动中...",
        running: `运行中 (PID ${pid})`,
        failed: "启动失败",
      };
      const statusColor: Record<string, string> = {
        stopped: "var(--text-muted)",
        starting: "var(--color-orange)",
        running: "var(--color-green)",
        failed: "var(--color-red)",
      };
      section.createEl("p", {
        text: `Core 状态: ${statusLabel[status]}`,
        attr: { style: `color: ${statusColor[status]}; font-size: 12px; margin: 8px 0;` },
      });

      const btnRow = new Setting(section);
      if (launcher.isRunning()) {
        btnRow.addButton((btn) =>
          btn.setButtonText("停止 Core").setWarning().onClick(() => {
            launcher.stop();
            setTimeout(() => this.display(), 300);
          })
        );
      } else {
        btnRow.addButton((btn) =>
          btn
            .setButtonText("启动 Core")
            .setCta()
            .setDisabled(!supported || !launch.binaryPath)
            .onClick(async () => {
              await launcher.start(launch.binaryPath);
              setTimeout(() => this.display(), 500);
            })
        );
      }

      const logs = launcher.getLogs();
      if (logs.length > 0) {
        const logBox = section.createEl("pre", {
          attr: {
            style:
              "background: var(--background-secondary); padding: 8px; border-radius: 4px; max-height: 160px; overflow: auto; font-size: 11px; margin-top: 8px;",
          },
        });
        logBox.textContent = logs.slice(-50).join("\n");
      }
    }
  }

  private buildCoreConnectSection(containerEl: HTMLElement) {
    const coreSection = containerEl.createDiv("sl-setting-section");
    coreSection.createEl("h4", { text: "Core 连接", cls: "sl-setting-heading" });

    new Setting(coreSection)
      .setName("Core 地址")
      .setDesc("Sideloom Core 的 WebSocket 地址，默认 ws://localhost:30001/ws")
      .addText((text) =>
        text
          .setPlaceholder("ws://localhost:30001/ws")
          .setValue(this.plugin.settings.coreUrl)
          .onChange((value) => {
            this.plugin.settings.coreUrl = value.trim() || "ws://localhost:30001/ws";
            this.plugin.saveSettings();
          })
      );

    new Setting(coreSection)
      .setName("Display 地址")
      .setDesc("Sideloom Display PWA 的部署地址，用于生成扫码配对 URL")
      .addText((text) =>
        text
          .setPlaceholder("http://localhost:30002")
          .setValue(this.plugin.settings.displayUrl)
          .onChange((value) => {
            this.plugin.settings.displayUrl = value.trim() || "http://localhost:30002";
            this.plugin.saveSettings();
          })
      );

    new Setting(coreSection)
      .setName("设备 Token")
      .setDesc("配对后自动填入，无需手动填写")
      .addText((text) =>
        text
          .setPlaceholder("自动生成")
          .setValue(this.plugin.settings.coreToken)
          .setDisabled(true)
      );

    const status = this.plugin.coreConnected ? "已连接" : "未连接";
    const statusColor = this.plugin.coreConnected ? "var(--color-green)" : "var(--text-muted)";
    coreSection.createEl("p", {
      text: `状态: ${status}`,
      attr: { style: `color: ${statusColor}; font-size: 12px; margin-top: 8px;` },
    });

    if (this.plugin.coreConnected) {
      new Setting(coreSection).addButton((btn) =>
        btn.setButtonText("断开连接").onClick(() => {
          this.plugin.disconnectCore();
          this.display();
        })
      );
    } else {
      new Setting(coreSection).addButton((btn) =>
        btn
          .setButtonText("连接 Core")
          .setCta()
          .onClick(() => {
            this.plugin.connectCore();
            setTimeout(() => this.display(), 500);
          })
      );
    }
  }

  private isDailyNotePluginEnabled(): boolean {
    const dnPlugin = (this.app as any).internalPlugins?.getPluginById?.("daily-notes");
    return !!(dnPlugin?.enabled);
  }

  private importDailyNoteSettings() {
    const dnPlugin = (this.app as any).internalPlugins?.getPluginById?.("daily-notes");
    if (!dnPlugin?.enabled) return;
    const opts = dnPlugin.instance?.options;
    if (!opts) return;
    if (opts.folder != null) {
      this.plugin.settings.dailyNote.outputFolder = opts.folder;
    }
    if (opts.template) {
      this.plugin.settings.dailyNote.templateFile = opts.template;
    }
    if (opts.format) {
      this.plugin.settings.dailyNote.fileNameFormat = opts.format;
    }
    this.plugin.saveSettings();
  }

  private buildQuickActionSection(
    containerEl: HTMLElement,
    label: string,
    config: QuickActionConfig
  ) {
    const section = containerEl.createDiv("sl-setting-section");
    section.createEl("h4", { text: label, cls: "sl-setting-heading" });

    new Setting(section)
      .setName("模板文件")
      .setDesc("新建时复制该文件内容。留空则不使用模板。")
      .addText((text) =>
        text
          .setPlaceholder("不指定模板")
          .setValue(config.templateFile)
          .onChange((value) => {
            config.templateFile = value.trim();
            this.plugin.saveSettings();
          })
      )
      .addButton((btn) =>
        btn.setButtonText("浏览").onClick(() => {
          new FileSuggestModal(this.app, (path) => {
            config.templateFile = path;
            this.plugin.saveSettings();
            this.display();
          }).open();
        })
      );

    new Setting(section)
      .setName("输出目录")
      .setDesc("新建文件存放的目录。留空则保存在仓库根目录。")
      .addText((text) =>
        text
          .setPlaceholder("仓库根目录")
          .setValue(config.outputFolder)
          .onChange((value) => {
            config.outputFolder = value.trim();
            this.plugin.saveSettings();
          })
      )
      .addButton((btn) =>
        btn.setButtonText("浏览").onClick(() => {
          new FolderSuggestModal(this.app, (path) => {
            config.outputFolder = path;
            this.plugin.saveSettings();
            this.display();
          }).open();
        })
      );

    this.buildFileNameFormatSetting(section, config);
  }

  private buildFileNameFormatSetting(section: HTMLElement, config: QuickActionConfig) {
    const PRESETS: { value: string; label: string }[] = [
      { value: "YYYY-MM-DD", label: "YYYY-MM-DD (2026-06-01)" },
      { value: "YYYY-MM-DD-dddd", label: "YYYY-MM-DD-dddd (2026-06-01-星期一)" },
      { value: "YYYY/MM/DD", label: "YYYY/MM/DD (2026/06/01)" },
      { value: "YYYYMMDD", label: "YYYYMMDD (20260601)" },
      { value: "YY-MM-DD", label: "YY-MM-DD (26-06-01)" },
      { value: "YYYY年MM月DD日", label: "YYYY年MM月DD日 (2026年06月01日)" },
      { value: "YYYY-MM-DD-HHmm", label: "YYYY-MM-DD-HHmm (2026-06-01-1030)" },
      { value: "{{date}}", label: "{{date}} (YYYYMMDD)" },
      { value: "{{datetime}}", label: "{{datetime}} (YYYYMMDDHHmmss)" },
      { value: "note-{{date}}", label: "note-{{date}}" },
      { value: "idea-{{date}}", label: "idea-{{date}}" },
    ];

    const isPreset = PRESETS.some((p) => p.value === config.fileNameFormat);
    const dropdownValue = isPreset ? config.fileNameFormat : "__custom__";

    const setting = new Setting(section)
      .setName("文件名格式")
      .setDesc("支持 YYYY/MM/DD/HH/mm/ss/dddd 和 {{date}}/{{datetime}} 占位符");

    setting.addDropdown((dd) => {
      dd.addOption("__custom__", "自定义…");
      for (const p of PRESETS) {
        dd.addOption(p.value, p.label);
      }
      dd.setValue(dropdownValue);
      dd.onChange(async (value) => {
        if (value === "__custom__") return;
        config.fileNameFormat = value;
        await this.plugin.saveSettings();
        this.display();
      });
    });

    if (!isPreset) {
      setting.addText((text) =>
        text
          .setPlaceholder("YYYY-MM-DD")
          .setValue(config.fileNameFormat)
          .onChange(async (value) => {
            config.fileNameFormat = value.trim();
            await this.plugin.saveSettings();
          })
      );
    }
  }
}
