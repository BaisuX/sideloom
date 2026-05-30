import { PluginSettingTab, Setting, FuzzySuggestModal, App } from "obsidian";
import type SideloomPlugin from "./main";

export interface QuickActionConfig {
  templateFile: string;
  outputFolder: string;
  fileNameFormat: string;
}

export interface SideloomSettings {
  dailyNote: QuickActionConfig;
  newNote: QuickActionConfig;
  idea: QuickActionConfig;
  taskOutputFolder: string;
  coreUrl: string;
  coreToken: string;
  displayUrl: string;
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
  coreUrl: "ws://localhost:30001/ws",
  coreToken: "",
  displayUrl: "http://localhost:30002",
};

export function resolveFileName(format: string): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, "");
  const datetime =
    date +
    String(now.getHours()).padStart(2, "0") +
    String(now.getMinutes()).padStart(2, "0") +
    String(now.getSeconds()).padStart(2, "0");
  return format.replace(/\{\{datetime\}\}/g, datetime).replace(/\{\{date\}\}/g, date);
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

  constructor(app: App, plugin: SideloomPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h3", { text: "Sideloom 设置" });

    this.buildQuickActionSection(containerEl, "每日笔记", this.plugin.settings.dailyNote);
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
      new Setting(coreSection)
        .addButton((btn) =>
          btn.setButtonText("断开连接").onClick(() => {
            this.plugin.disconnectCore();
            this.display();
          })
        );
    } else {
      new Setting(coreSection)
        .addButton((btn) =>
          btn.setButtonText("连接 Core").setCta().onClick(() => {
            this.plugin.connectCore();
            setTimeout(() => this.display(), 500);
          })
        );
    }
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

    new Setting(section)
      .setName("文件名格式")
      .setDesc("{{date}} 替换为 YYYYMMDD，{{datetime}} 替换为 YYYYMMDDHHmmss")
      .addText((text) =>
        text
          .setPlaceholder("note-{{date}}")
          .setValue(config.fileNameFormat)
          .onChange((value) => {
            config.fileNameFormat = value.trim() || "note-{{date}}";
            this.plugin.saveSettings();
          })
      );
  }
}
