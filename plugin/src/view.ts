import { ItemView, WorkspaceLeaf, Modal, Notice, Setting, FuzzySuggestModal, App, TFolder } from "obsidian";
import QRCode from "qrcode";
import * as os from "os";
import SideloomPlugin from "./main";
import { QuickActionConfig, resolveFileName } from "./settings";
import { collectDashboardData, DashboardFileItem, LinkState } from "./dashboard-data";
import type { DashboardSection } from "./dashboard-config";

export const VIEW_TYPE_SIDELOOM = "sideloom-dashboard-view";
const MAIN_TASKS_FILE_NAME = "sideloom-tasks.md";
const TASKS_FILE_PREFIX = "sideloom-tasks";

const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const ARCHIVE_DAYS = 30;

const LUNAR_MONTH_NAMES = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "腊"];
const LUNAR_DAY_NAMES = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];
const LUNAR_GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const LUNAR_ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function getLunarInfo(date: Date): string {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const ganIdx = (y - 4) % 10;
  const zhiIdx = (y - 4) % 12;
  const gan = LUNAR_GAN[ganIdx >= 0 ? ganIdx : ganIdx + 10];
  const zhi = LUNAR_ZHI[zhiIdx >= 0 ? zhiIdx : zhiIdx + 12];
  const lunarMonth = LUNAR_MONTH_NAMES[(m - 1) % 12];
  const lunarDay = LUNAR_DAY_NAMES[Math.min(d - 1, 29)];
  return `${lunarMonth}月${lunarDay} ${gan}${zhi}年`;
}

interface TaskItem {
  id: string;
  label: string;
  priority: "high" | "medium" | "low";
  due: string;
  done: boolean;
  completedAt: string;
  children: TaskItem[];
}

type FilterKey = "all" | "undone" | "today" | "tomorrow" | "week";
type SortKey = "default" | "priority" | "due";

const DEFAULT_TASKS: TaskItem[] = [
  { id: "t1", label: "完成 Sideloom 插件原型设计", priority: "high", due: "2026-05-31", done: false, completedAt: "", children: [] },
  { id: "t2", label: "Review 技术方案文档", priority: "high", due: "2026-05-28", done: true, completedAt: "2026-05-28", children: [] },
  { id: "t3", label: "同步本周任务到手机端", priority: "medium", due: "2026-06-01", done: false, completedAt: "", children: [] },
  { id: "t4", label: "整理灵感笔记分类标签", priority: "low", due: "2026-06-03", done: false, completedAt: "", children: [] },
];

function createStableTaskId(): string {
  return `tsk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const TASK_LINE_RE = /^(\s*)- \[(.)\] (.+?)( \| id:([A-Za-z0-9_-]+))?( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?( \| completed:(\d{4}-\d{2}-\d{2}))?\s*$/;

export class DashboardView extends ItemView {
  private plugin: SideloomPlugin;
  private clockInterval: number | null = null;
  private tasks: TaskItem[] = [];
  private currentFile: string;
  private activeFilter: FilterKey = "all";
  private activeSort: SortKey = "default";
  private editModal: EditTaskModal | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: SideloomPlugin) {
    super(leaf);
    this.plugin = plugin;
    this.currentFile = this.mainTasksPath;
  }

  private get mainTasksPath(): string {
    const folder = this.plugin.settings.taskOutputFolder;
    return folder ? `${folder}/${MAIN_TASKS_FILE_NAME}` : MAIN_TASKS_FILE_NAME;
  }

  private taskPath(name: string): string {
    const folder = this.plugin.settings.taskOutputFolder;
    return folder ? `${folder}/${name}` : name;
  }

  getViewType(): string {
    return VIEW_TYPE_SIDELOOM;
  }

  getDisplayText(): string {
    return "Sideloom";
  }

  getIcon(): string {
    return "columns";
  }

  async onOpen() {
    await this.loadTasks();
    const container = this.contentEl;
    container.empty();
    container.addClass("sideloom-dashboard");

    container.innerHTML = this.buildHTML();

this.updateTime();
    this.clockInterval = window.setInterval(() => this.updateTime(), 1000);
    this.attachListeners();
    this.updateDeviceStatus();
  }

  async onClose() {
    if (this.clockInterval !== null) {
      window.clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
    this.contentEl.empty();
  }

  updateDeviceStatus() {
    if (!this.plugin.settings.syncMode) return;
    const el = this.contentEl.querySelector("#sl-device-status-inline") as HTMLElement;
    const select = this.contentEl.querySelector("#sl-device-select") as HTMLSelectElement;
    const qrBtn = this.contentEl.querySelector("#sl-qr-btn") as HTMLElement;
    if (!el) return;

    const connected = this.plugin.coreConnected;

    this.updateConnectButton(qrBtn, connected);

    if (!connected) {
      const failed = this.plugin.connectionFailed;
      el.innerHTML = failed
        ? '<span class="sl-device-dot off"></span> 连接失败'
        : '<span class="sl-device-dot off"></span> 未连接';
      el.className = "sl-device-inline sl-device-offline";
      if (select) {
        select.innerHTML = '<option value="">全部设备</option>';
      }
      return;
    }

    const displays = this.plugin.onlineDisplays;
    el.className = "sl-device-inline sl-device-online";

    if (displays.size === 0) {
      el.innerHTML = '<span class="sl-device-dot on"></span> Core 已连接 · 等待设备';
      if (select) {
        select.innerHTML = '<option value="">全部设备</option>';
      }
      return;
    }

    const names: string[] = [];
    for (const [, name] of displays) {
      names.push(name);
    }
    el.innerHTML = `<span class="sl-device-dot on"></span> ${names.join(", ")}`;

    if (select) {
      const currentValue = select.value;
      select.innerHTML = '<option value="">全部设备</option>';
      for (const [id, name] of displays) {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = name;
        select.appendChild(opt);
      }
      if (currentValue && displays.has(currentValue)) {
        select.value = currentValue;
      }
    }
  }

  private updateConnectButton(btn: HTMLElement | null, connected: boolean) {
    if (!btn) return;
    const iconText = connected ? "📱" : (this.plugin.connectionFailed ? "⚠️" : "🔌");
    const label = connected ? "扫码连接" : (this.plugin.connectionFailed ? "连接失败 重试" : "连接 Core");
    btn.innerHTML = `<span class="sl-icon qr" aria-hidden="true">${iconText}</span>${label}`;
    btn.setAttribute("title", connected ? "扫码连接手机端" : "连接 Core");
    btn.classList.toggle("sl-action-btn-warn", !connected && this.plugin.connectionFailed);
  }

  // ---- File Management ----

  private async switchFile(path: string) {
    this.currentFile = path;
    this.tasks = [];
    this.activeFilter = "all";
    this.activeSort = "default";
    this.editModal?.close();
    this.editModal = null;
    await this.loadTasks();
    this.renderFull();
  }

  private async createTaskFile(name: string) {
    const safe = name.replace(/[\\/:*?"<>|]/g, "-").trim() || "list";
    const path = this.taskPath(`sideloom-tasks-${safe}.md`);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (!existing) {
      await this.ensureFolder(this.plugin.settings.taskOutputFolder);
      await this.app.vault.create(path, "# Sideloom 待办清单\n");
    }
    await this.switchFile(path);
  }

  private fileName(path: string): string {
    const name = path.replace(/\.md$/, "").split("/").pop() || "";
    return name.replace(/^sideloom-tasks-?/, "") || "主清单";
  }

  // ---- Markdown Task Persistence ----

  private taskToMarkdown(t: TaskItem, indent = ""): string {
    const check = t.done ? "x" : " ";
    const meta = [`id:${t.id}`, `priority:${t.priority}`];
    if (t.due) meta.push(`due:${t.due}`);
    if (t.done && t.completedAt) meta.push(`completed:${t.completedAt}`);
    return `${indent}- [${check}] ${t.label} | ${meta.join(" | ")}`;
  }

  private parseTaskLine(line: string, fallbackId: string): { task: TaskItem; isChild: boolean; usedFallbackId: boolean } | null {
    const m = line.match(TASK_LINE_RE);
    if (!m) return null;
    const parsedId = m[5] || fallbackId;
    return {
      isChild: m[1].length > 0,
      usedFallbackId: !m[5],
      task: {
        id: parsedId,
        done: m[2] === "x",
        label: m[3].trim(),
        priority: (m[7] as TaskItem["priority"]) || "medium",
        due: m[9] || "",
        completedAt: m[11] || "",
        children: [],
      },
    };
  }

  private async loadTasks() {
    try {
      const raw = await this.app.vault.adapter.read(this.currentFile);
      const lines = raw.split("\n");
      const parsed: TaskItem[] = [];
      let currentParent: TaskItem | null = null;
      let needsMigration = false;
      for (const line of lines) {
        const parentId = createStableTaskId();
        const childId = currentParent
          ? createStableTaskId()
          : parentId;
        const parsedLine = this.parseTaskLine(line, line.match(/^\s+/) ? childId : parentId);
        if (!parsedLine) continue;
        needsMigration = needsMigration || parsedLine.usedFallbackId;
        if (parsedLine.isChild && currentParent) {
          currentParent.children.push(parsedLine.task);
        } else {
          parsed.push(parsedLine.task);
          currentParent = parsedLine.task;
        }
      }
      if (parsed.length > 0) {
        this.tasks = parsed;
      } else {
        this.tasks = [];
      }
      if (needsMigration) {
        await this.saveTasksToFile();
      }
      await this.archiveOldTasks();
      return;
    } catch (e) {
      console.error("[Sideloom] View: 读取任务文件失败", e);
    }
    if (this.currentFile === this.mainTasksPath) {
      this.tasks = structuredClone(DEFAULT_TASKS);
      await this.saveTasksToFile();
    } else {
      this.tasks = [];
      await this.saveTasksToFile();
    }
  }

  private async saveTasksToFile() {
    const lines = ["# Sideloom 待办清单", ""];
    for (const t of this.tasks) {
      lines.push(this.taskToMarkdown(t));
      for (const child of t.children) {
        lines.push(this.taskToMarkdown(child, "  "));
      }
    }
    await this.ensureFolder(this.plugin.settings.taskOutputFolder);
    await this.app.vault.adapter.write(this.currentFile, lines.join("\n") + "\n");
    this.pushToCore();
  }

  private pushToCore(targetDisplayId?: string) {
    if (!this.plugin.ws || this.plugin.ws.readyState !== WebSocket.OPEN) {
      console.log("[Sideloom] View: pushToCore 跳过，WS 未连接");
      return;
    }
    const content = this.tasks
      .flatMap((t) => [this.taskToMarkdown(t), ...t.children.map((child) => this.taskToMarkdown(child, "  "))])
      .join("\n");
    this.plugin.sendKanbanSync(this.fileName(this.currentFile), content, targetDisplayId);
  }

  async pushAllFiles() {
    if (!this.plugin.ws || this.plugin.ws.readyState !== WebSocket.OPEN) {
      new Notice("Sideloom: 未连接 Core，无法推送");
      return;
    }
    const folder = this.plugin.settings.taskOutputFolder;
    const files = this.app.vault.getFiles()
      .filter((f) => {
        if (!f.name.startsWith(TASKS_FILE_PREFIX) || !f.name.endsWith(".md") || f.name.includes("archive")) return false;
        if (folder) return f.path.startsWith(folder + "/");
        return !f.path.includes("/");
      });
    if (files.length === 0) {
      new Notice("Sideloom: 暂无待办清单可推送");
      return;
    }
    let pushed = 0;
    for (const f of files) {
      try {
        const raw = await this.app.vault.adapter.read(f.path);
        const lines = raw.split("\n");
        const taskLines = lines.filter((l) => TASK_LINE_RE.test(l));
        if (taskLines.length > 0) {
          if (this.plugin.sendKanbanSync(this.fileName(f.path), taskLines.join("\n"))) {
            pushed++;
          }
        }
      } catch (e) {
        console.error("[Sideloom] View: 推送文件失败", f.path, e);
      }
    }
    new Notice(`Sideloom: 已推送 ${pushed} 份清单`);
  }

  // ---- Archive ----

  private async archiveOldTasks() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - ARCHIVE_DAYS);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const toArchive: TaskItem[] = [];
    const keep: TaskItem[] = [];

    for (const t of this.tasks) {
      if (t.done && t.completedAt && t.completedAt < cutoffStr) {
        toArchive.push(t);
      } else {
        keep.push(t);
      }
    }

    if (toArchive.length === 0) return;

    this.tasks = keep;
    await this.appendToArchive(toArchive);
    await this.saveTasksToFile();
  }

  private async archiveTask(id: string) {
    const task = this.tasks.find((t) => t.id === id);
    if (!task || !task.done) return;
    this.tasks = this.tasks.filter((t) => t.id !== id);
    await this.appendToArchive([task]);
    await this.saveTasksToFile();
    this.refreshTaskList();
    new Notice(`Sideloom: 已归档「${task.label}」`);
  }

  private async appendToArchive(tasks: TaskItem[]) {
    const archivePath = this.currentFile.replace(/\.md$/, "-archive.md");
    let archiveLines: string[] = [];
    try {
      const existing = await this.app.vault.adapter.read(archivePath);
      archiveLines = existing.split("\n");
      if (archiveLines[archiveLines.length - 1] === "") archiveLines.pop();
    } catch (e) {
      console.error("[Sideloom] View: 读取归档文件失败", e);
      archiveLines = ["# Sideloom 待办清单 (归档)", ""];
    }

    for (const t of tasks) {
      archiveLines.push(this.taskToMarkdown(t));
      for (const child of t.children) {
        archiveLines.push(this.taskToMarkdown(child, "  "));
      }
    }

    await this.app.vault.adapter.write(archivePath, archiveLines.join("\n") + "\n");
  }

  // ---- Filter & Sort ----

  private matchesFilter(task: TaskItem, filter: FilterKey, todayStr: string, tomorrowStr: string, weekEndStr: string): boolean {
    switch (filter) {
      case "undone":
        return !task.done;
      case "today":
        return task.due === todayStr;
      case "tomorrow":
        return task.due === tomorrowStr;
      case "week":
        return !!task.due && task.due >= todayStr && task.due <= weekEndStr;
      default:
        return true;
    }
  }

  private getFilterContext() {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().slice(0, 10);
    const weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const weekEndStr = weekEnd.toISOString().slice(0, 10);
    return { todayStr, tomorrowStr, weekEndStr };
  }

  private getFilteredTasks(): TaskItem[] {
    const { todayStr, tomorrowStr, weekEndStr } = this.getFilterContext();
    const filtered = this.tasks.filter((task) => {
      if (this.matchesFilter(task, this.activeFilter, todayStr, tomorrowStr, weekEndStr)) return true;
      return task.children.some((child) => this.matchesFilter(child, this.activeFilter, todayStr, tomorrowStr, weekEndStr));
    });
    return this.sortTasks(filtered);
  }

  private sortTasks(tasks: TaskItem[]): TaskItem[] {
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    switch (this.activeSort) {
      case "priority":
        return [...tasks].sort((a, b) => {
          const pa = priorityOrder[a.priority] ?? 9;
          const pb = priorityOrder[b.priority] ?? 9;
          return pa - pb;
        });
      case "due":
        return [...tasks].sort((a, b) => {
          if (!a.due && !b.due) return 0;
          if (!a.due) return 1;
          if (!b.due) return -1;
          return a.due.localeCompare(b.due);
        });
      default:
        return tasks;
    }
  }

  private getFilterCounts() {
    const { todayStr, tomorrowStr, weekEndStr } = this.getFilterContext();
    const countFor = (filter: FilterKey) => this.tasks.filter((task) => {
      if (filter === "all") return true;
      if (this.matchesFilter(task, filter, todayStr, tomorrowStr, weekEndStr)) return true;
      return task.children.some((child) => this.matchesFilter(child, filter, todayStr, tomorrowStr, weekEndStr));
    }).length;

    return {
      all: this.tasks.length,
      undone: countFor("undone"),
      today: countFor("today"),
      tomorrow: countFor("tomorrow"),
      week: countFor("week"),
    };
  }

  // ---- HTML ----

  private buildHTML(): string {
    const todayStr = new Date().toISOString().slice(0, 10);
    const counts = this.getFilterCounts();
    const sortLabel: Record<SortKey, string> = { default: "默认", priority: "优先级", due: "截止日期" };
    const syncMode = this.plugin.settings.syncMode;
    const dashboardCards = this.renderDashboardCards();

    return `
      <div class="sl-grid">
        <div class="sl-card">
          <div class="sl-time-card">
            <svg class="sl-analog" id="sl-analog" viewBox="0 0 64 64" width="52" height="52">
              <circle cx="32" cy="32" r="27" fill="none" stroke="var(--background-modifier-border)" stroke-width="3"/>
              <line id="sl-analog-h" x1="32" y1="32" x2="32" y2="16" stroke="var(--text-normal)" stroke-width="2.2" stroke-linecap="round"/>
              <line id="sl-analog-m" x1="32" y1="32" x2="32" y2="10" stroke="var(--text-muted)" stroke-width="1.6" stroke-linecap="round"/>
              <line id="sl-analog-s" x1="32" y1="32" x2="32" y2="8" stroke="var(--color-red)" stroke-width="0.8" stroke-linecap="round"/>
              <circle cx="32" cy="32" r="2" fill="var(--interactive-accent)"/>
            </svg>
            <div class="sl-time-info">
              <div class="sl-clock" id="sl-clock">12:00<span class="sl-clock-seconds">:00</span></div>
              <p class="sl-date" id="sl-date"></p>
              <p class="sl-lunar" id="sl-lunar"></p>
            </div>
          </div>
        </div>

        <div class="sl-card sl-col-span-2">
          <div class="sl-card-header">
            <span class="sl-card-title">快捷入口</span>
            <div class="sl-card-header-right">
              ${syncMode ? `<span id="sl-device-status-inline" class="sl-device-inline"></span>` : ""}
              ${syncMode ? `<button class="sl-device-btn" id="sl-device-btn" title="设备管理">📱 设备</button>` : ""}
              <span class="sl-card-badge">Quick</span>
            </div>
          </div>
          <div class="sl-quick-actions">
            <button class="sl-action-btn" data-action="daily-note">
              <span class="sl-icon daily" aria-hidden="true">📝</span>
              每日笔记
            </button>
            <button class="sl-action-btn" data-action="new-file">
              <span class="sl-icon task" aria-hidden="true">📄</span>
              新笔记
            </button>
            <button class="sl-action-btn" data-action="capture-idea">
              <span class="sl-icon idea" aria-hidden="true">💡</span>
              灵感
            </button>
            ${syncMode ? `<button class="sl-action-btn" data-action="push-note">
              <span class="sl-icon push-note" aria-hidden="true">📤</span>
              推送笔记
            </button>` : ""}
            ${syncMode ? `<button class="sl-action-btn sl-qr-action-btn" id="sl-qr-btn" title="扫码连接手机端">
              <span class="sl-icon qr" aria-hidden="true">📱</span>
              扫码连接
            </button>` : ""}
          </div>
        </div>

        <div class="sl-card sl-task-card sl-col-span-3">
          <div class="sl-card-header">
            <span class="sl-card-title">待办清单</span>
            <div class="sl-card-header-right">
              ${syncMode ? `<button class="sl-push-btn" id="sl-push-btn" title="推送全部清单到手机">📲 推送</button>` : ""}
              <select class="sl-file-select" id="sl-file-select">${this.buildFileOptions()}</select>
              <button class="sl-new-list-btn" id="sl-new-list-btn" title="新建清单">+</button>
            </div>
          </div>

          <div class="sl-add-task">
            <input type="text" id="sl-task-input" placeholder="输入待办事项…" maxlength="120" />
            <div class="sl-task-ref-picker" id="sl-task-ref-picker">
              <input type="text" id="sl-task-ref-label" placeholder="关联文档" readonly />
              <input type="hidden" id="sl-task-ref-value" />
              <button type="button" id="sl-task-ref-btn">浏览</button>
              <button type="button" id="sl-task-ref-clear" title="清除关联文档">×</button>
            </div>
            <select id="sl-task-priority-select">
              <option value="medium">中</option>
              <option value="high">高</option>
              <option value="low">低</option>
            </select>
            <input type="date" id="sl-task-due" value="${todayStr}" />
            <button id="sl-add-task-btn">新增</button>
          </div>

          <div class="sl-filter-bar" role="tablist" aria-label="任务筛选">
            <button class="sl-filter-btn${this.activeFilter === "all" ? " active" : ""}" data-filter="all" role="tab" aria-selected="${this.activeFilter === "all"}">全部(${counts.all})</button>
            <button class="sl-filter-btn${this.activeFilter === "undone" ? " active" : ""}" data-filter="undone" role="tab" aria-selected="${this.activeFilter === "undone"}">未完成(${counts.undone})</button>
            <button class="sl-filter-btn${this.activeFilter === "today" ? " active" : ""}" data-filter="today" role="tab" aria-selected="${this.activeFilter === "today"}">今天(${counts.today})</button>
            <button class="sl-filter-btn${this.activeFilter === "tomorrow" ? " active" : ""}" data-filter="tomorrow" role="tab" aria-selected="${this.activeFilter === "tomorrow"}">明天(${counts.tomorrow})</button>
            <button class="sl-filter-btn${this.activeFilter === "week" ? " active" : ""}" data-filter="week" role="tab" aria-selected="${this.activeFilter === "week"}">最近7天(${counts.week})</button>
            <span class="sl-filter-sep"></span>
            <button class="sl-sort-btn" id="sl-sort-btn" title="切换排序">排序: ${sortLabel[this.activeSort]} ↕</button>
          </div>

          <ul class="sl-task-list" id="sl-task-list">
            ${this.renderTaskItems()}
          </ul>
        </div>

        ${dashboardCards}
      </div>
    `;
  }

  private dashboardSectionEnabled(section: DashboardSection): boolean {
    const dashboard = this.plugin.settings.dashboard;
    return !!dashboard?.enabled && dashboard.sections.includes(section);
  }

  private renderDashboardCards(): string {
    const dashboard = this.plugin.settings.dashboard;
    if (!dashboard?.enabled) return "";
    const data = collectDashboardData(this.app, dashboard);
    const cards: string[] = [];

    if (this.dashboardSectionEnabled("inbox")) {
      cards.push(this.renderInboxCard(data.inbox));
    }
    if (this.dashboardSectionEnabled("knowledgeMaps")) {
      cards.push(this.renderLinkCard("知识地图", "Knowledge", data.knowledgeMaps));
    }
    if (this.dashboardSectionEnabled("reviews")) {
      cards.push(this.renderLinkCard("复盘维护", "Review", data.reviews));
    }
    if (this.dashboardSectionEnabled("quickLinks")) {
      cards.push(this.renderLinkCard("常用入口", "Links", data.quickLinks, "sl-col-span-3"));
    }

    return cards.join("");
  }

  private renderInboxCard(inbox: ReturnType<typeof collectDashboardData>["inbox"]): string {
    const items = inbox.items.length > 0
      ? inbox.items.map((item) => this.renderFileRow(item, item.ageDays >= this.plugin.settings.dashboard.inbox.staleDays)).join("")
      : `<div class="sl-empty-hint">${
          !inbox.configured
            ? "未配置收件箱目录，可在设置中指定"
            : inbox.exists
              ? "收件箱很干净"
              : `收件箱目录不存在：${this.escapeHtml(inbox.folder)}`
        }</div>`;
    return `
      <div class="sl-card">
        <div class="sl-card-header">
          <span class="sl-card-title">收件箱</span>
          <span class="sl-card-badge">${inbox.stale}/${inbox.total}</span>
        </div>
        <div class="sl-metric-grid">
          <div class="sl-metric"><strong>${inbox.total}</strong><span>待整理</span></div>
          <div class="sl-metric${inbox.stale > 0 ? " warn" : ""}"><strong>${inbox.stale}</strong><span>已超期</span></div>
        </div>
        <div class="sl-link-list">${items}</div>
      </div>
    `;
  }

  private renderLinkCard(title: string, badge: string, links: LinkState[], cls = ""): string {
    const items = links.length > 0
      ? links.map((link) => `
        <button class="sl-link-row${link.exists ? "" : " missing"}" data-open-path="${this.escapeHtml(link.path)}" title="${this.escapeHtml(link.path)}">
          <span>${this.escapeHtml(link.title)}</span>
          <small>${link.exists ? (link.isFolder ? "目录" : "文档") : "未找到"}</small>
        </button>
      `).join("")
      : `<div class="sl-empty-hint">暂无配置入口</div>`;
    return `
      <div class="sl-card ${cls}">
        <div class="sl-card-header">
          <span class="sl-card-title">${this.escapeHtml(title)}</span>
          <span class="sl-card-badge">${this.escapeHtml(badge)}</span>
        </div>
        <div class="sl-link-list">${items}</div>
      </div>
    `;
  }

  private renderFileRow(item: DashboardFileItem, warn = false): string {
    return `
      <button class="sl-link-row${warn ? " warn" : ""}" data-open-path="${this.escapeHtml(item.path)}" title="${this.escapeHtml(item.path)}">
        <span>${this.escapeHtml(item.title)}</span>
        <small>${this.formatRelativeDays(item.ageDays)}</small>
      </button>
    `;
  }

  private formatRelativeDays(days: number): string {
    if (days <= 0) return "今天";
    if (days === 1) return "昨天";
    return `${days} 天前`;
  }

  private buildFileOptions(): string {
    const folder = this.plugin.settings.taskOutputFolder;
    const files = this.app.vault.getFiles()
      .filter((f) => {
        if (!f.name.startsWith(TASKS_FILE_PREFIX) || !f.name.endsWith(".md") || f.name.includes("archive")) return false;
        if (folder) return f.path.startsWith(folder + "/");
        return !f.path.includes("/");
      })
      .map((f) => f.path);
    if (files.length === 0) files.push(this.currentFile);
    return files
      .map((p) => `<option value="${this.escapeHtml(p)}"${p === this.currentFile ? " selected" : ""}>${this.escapeHtml(this.fileName(p))}</option>`)
      .join("");
  }

  private renderTaskItems(): string {
    const filtered = this.getFilteredTasks();
    if (filtered.length === 0) {
      return '<li class="sl-task-empty">暂无待办事项</li>';
    }
    return filtered
      .map((t) => {
        const display = this.getTaskDisplay(t.label);
        return `
        <li class="sl-task-item${t.done ? " done" : ""}" data-id="${t.id}" tabindex="0" role="listitem" aria-label="${this.escapeHtml(t.label)}" draggable="true">
          <span class="sl-task-drag-handle" aria-hidden="true">⠿</span>
          <span class="sl-task-checkbox" data-toggle-task="${this.escapeHtml(t.id)}" role="checkbox" aria-checked="${t.done}" tabindex="0">✓</span>
          <span class="sl-task-label">
            <span class="sl-task-label-text" data-toggle-task="${this.escapeHtml(t.id)}" role="button" tabindex="0">${this.escapeHtml(display.text)}</span>
            ${this.renderTaskRefs(display.refs)}
          </span>
          ${this.renderTaskMeta(t)}
          ${this.renderTaskActions(t)}
          ${this.renderSubtaskItems(t)}
        </li>`;
      })
      .join("");
  }

  private renderSubtaskItems(task: TaskItem): string {
    const { todayStr, tomorrowStr, weekEndStr } = this.getFilterContext();
    const visibleChildren = this.activeFilter === "all"
      ? task.children
      : task.children.filter((child) => this.matchesFilter(child, this.activeFilter, todayStr, tomorrowStr, weekEndStr));
    if (visibleChildren.length === 0) return "";
    return `
      <ul class="sl-subtask-list" aria-label="子任务">
        ${visibleChildren.map((child) => {
          const display = this.getTaskDisplay(child.label);
          return `
            <li class="sl-subtask-item${child.done ? " done" : ""}" data-id="${this.escapeHtml(child.id)}">
              <span class="sl-subtask-line"></span>
              <span class="sl-task-checkbox sl-subtask-checkbox" data-toggle-task="${this.escapeHtml(child.id)}" role="checkbox" aria-checked="${child.done}" tabindex="0">✓</span>
              <span class="sl-task-label sl-subtask-label">
                <span class="sl-task-label-text" data-toggle-task="${this.escapeHtml(child.id)}" role="button" tabindex="0">${this.escapeHtml(display.text)}</span>
                ${this.renderTaskRefs(display.refs)}
              </span>
              ${this.renderTaskMeta(child, "sl-subtask")}
              ${this.renderTaskActions(child, true)}
            </li>
          `;
        }).join("")}
      </ul>
    `;
  }

  private getTaskDisplay(label: string): { text: string; refs: { title: string; path: string }[] } {
    const refs: { title: string; path: string }[] = [];
    const text = label
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, rawPath: string, alias?: string) => {
        const path = rawPath.trim();
        const title = (alias || path.split("/").pop() || path).replace(/\.md$/i, "").trim();
        refs.push({ title, path });
        return "";
      })
      .replace(/\s{2,}/g, " ")
      .trim();
    return {
      text: text || label,
      refs,
    };
  }

  private renderTaskRefs(refs: { title: string; path: string }[]): string {
    if (refs.length === 0) return "";
    return `
      <span class="sl-task-refs">
        ${refs.map((ref) => `<button class="sl-task-ref" data-open-path="${this.escapeHtml(ref.path)}" title="${this.escapeHtml(ref.path)}">${this.escapeHtml(ref.title)}</button>`).join("")}
      </span>
    `;
  }

  private renderTaskMeta(task: TaskItem, scopeClass = ""): string {
    const dueClasses = ["sl-task-due", scopeClass, !task.due ? "is-empty" : ""]
      .filter(Boolean)
      .join(" ");
    const priorityClasses = ["sl-task-priority", task.priority, scopeClass ? `${scopeClass}-priority` : ""]
      .filter(Boolean)
      .join(" ");
    const dueText = task.due || "\u2014";
    return `
      <span class="${dueClasses}">${this.escapeHtml(dueText)}</span>
      <span class="${priorityClasses}">${this.priorityLabel(task.priority)}</span>
    `;
  }


  private renderTaskActions(task: TaskItem, isSubtask = false): string {
    if (isSubtask) {
      return `
        <span class="sl-task-actions sl-subtask-actions">
          <span class="sl-task-edit sl-subtask-edit" data-edit="${this.escapeHtml(task.id)}" title="编辑">✎</span>
          <span class="sl-task-delete sl-subtask-delete" data-delete="${this.escapeHtml(task.id)}" title="删除">✕</span>
        </span>
      `;
    }
    return `
      <span class="sl-task-actions">
        <span class="sl-task-archive${task.done ? "" : " sl-hidden"}" data-archive="${this.escapeHtml(task.id)}" title="归档">📦</span>
        <span class="sl-task-edit" data-edit="${this.escapeHtml(task.id)}" title="编辑">✎</span>
        <span class="sl-task-subtask" data-add-subtask="${this.escapeHtml(task.id)}" title="新增子任务">＋</span>
        <span class="sl-task-delete" data-delete="${this.escapeHtml(task.id)}" title="删除">✕</span>
      </span>
    `;
  }
  // ---- Render ----

  private renderFull() {
    const container = this.contentEl;
    container.empty();
    container.innerHTML = this.buildHTML();
    this.attachListeners();
    this.updateDeviceStatus();
  }

  // ---- Task Management ----

  async applyTaskUpdate(payload: { listName: string; taskId?: string; label?: string; done: boolean; completedAt?: string }) {
    const task = payload.taskId
      ? this.findTaskById(payload.taskId)?.task
      : this.tasks.find((t) => t.label === payload.label);
    if (!task) return;
    if (task.done === payload.done) return;
    task.done = payload.done;
    task.completedAt = payload.done
      ? (payload.completedAt || new Date().toISOString().slice(0, 10))
      : "";
    await this.saveTasksToFile();
    if (task.done) await this.archiveOldTasks();
    this.pushToCore();
    this.refreshTaskList();
  }

  private async addTask(label: string, priority: TaskItem["priority"], due: string) {
    const id = createStableTaskId();
    this.tasks.push({ id, label, priority, due, done: false, completedAt: "", children: [] });
    await this.saveTasksToFile();
    this.refreshTaskList();
    const input = this.contentEl.querySelector("#sl-task-input") as HTMLInputElement;
    if (input) input.value = "";
  }

  private async addSubtask(parentId: string, label: string, refPath: string, priority: TaskItem["priority"], due: string) {
    const parent = this.tasks.find((t) => t.id === parentId);
    const trimmed = label.trim();
    if (!parent || !trimmed) return;
    if (this.isChildDueInvalid(due, parent.due)) {
      new Notice(`Sideloom: 子任务截止日期不能晚于父任务（${parent.due}）`);
      return;
    }
    const id = createStableTaskId();
    parent.children.push({
      id,
      label: refPath ? `${trimmed} [[${refPath}]]` : trimmed,
      priority,
      due,
      done: false,
      completedAt: "",
      children: [],
    });
    await this.saveTasksToFile();
    this.refreshTaskList();
  }

  private async toggleTask(id: string) {
    const found = this.findTaskById(id);
    const task = found?.task;
    if (task) {
      task.done = !task.done;
      if (task.done) {
        task.completedAt = new Date().toISOString().slice(0, 10);
      } else {
        task.completedAt = "";
      }
      await this.saveTasksToFile();
      if (task.done) await this.archiveOldTasks();
      this.refreshTaskList();
    }
  }

  private findTaskById(id: string): { task: TaskItem; parent: TaskItem | null } | null {
    for (const task of this.tasks) {
      if (task.id === id) return { task, parent: null };
      const child = task.children.find((item) => item.id === id);
      if (child) return { task: child, parent: task };
    }
    return null;
  }

  private async deleteTask(id: string) {
    const found = this.findTaskById(id);
    if (found?.parent) {
      found.parent.children = found.parent.children.filter((child) => child.id !== id);
      await this.saveTasksToFile();
      this.refreshTaskList();
      return;
    }
    this.tasks = this.tasks.filter((t) => t.id !== id);
    await this.saveTasksToFile();
    this.refreshTaskList();
  }

  private async reorderTask(draggedId: string, targetId: string) {
    const fromIdx = this.tasks.findIndex((t) => t.id === draggedId);
    const toIdx = this.tasks.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = this.tasks.splice(fromIdx, 1);
    this.tasks.splice(toIdx, 0, moved);
    await this.saveTasksToFile();
    this.refreshTaskList();
  }

  private startEditTask(id: string) {
    const found = this.findTaskById(id);
    const task = found?.task;
    if (!task) return;

    this.editModal?.close();
    let modal: EditTaskModal;
    modal = new EditTaskModal(this.app, task, found.parent, async (draft) => {
      if (found.parent && this.isChildDueInvalid(draft.due, found.parent.due)) {
        new Notice(`Sideloom: 子任务截止日期不能晚于父任务（${found.parent.due}）`);
        return false;
      }
      if (!found.parent) {
        const violatingChildren = this.findChildrenBeyondDue(task, draft.due);
        if (violatingChildren.length > 0) {
          const childNames = violatingChildren
            .slice(0, 2)
            .map((child) => this.getTaskDisplay(child.label).text)
            .join("、");
          const suffix = violatingChildren.length > 2 ? " 等子任务" : "";
          new Notice(`Sideloom: 父任务截止日期不能早于已有子任务（${childNames}${suffix}）`);
          return false;
        }
      }

      task.label = draft.refPath ? `${draft.label} [[${draft.refPath}]]` : draft.label;
      task.priority = draft.priority;
      task.due = draft.due;
      await this.saveTasksToFile();
      this.refreshTaskList();
      return true;
    }, () => {
      if (this.editModal === modal) this.editModal = null;
    });
    this.editModal = modal;
    modal.open();
  }

  private refreshTaskList() {
    const list = this.contentEl.querySelector("#sl-task-list");
    if (list) {
      list.innerHTML = this.renderTaskItems();
      this.attachTaskListeners();
    }
    this.refreshFilterBar();
  }

  private refreshFilterBar() {
    const bar = this.contentEl.querySelector(".sl-filter-bar");
    if (!bar) return;
    const counts = this.getFilterCounts();
    bar.querySelectorAll(".sl-filter-btn").forEach((btn) => {
      const filter = (btn as HTMLElement).dataset.filter as FilterKey;
      btn.textContent = `${this.filterLabel(filter)} ${counts[filter]}`;
      (btn as HTMLElement).setAttribute("aria-selected", String(filter === this.activeFilter));
    });
  }

  private filterLabel(f: FilterKey): string {
    return { all: "全部", undone: "未完成", today: "今天", tomorrow: "明天", week: "最近7天" }[f];
  }

  // ---- Quick Actions ----

  private async openDailyNote() {
    const plugin = (this.app as any).internalPlugins?.getPluginById?.("daily-notes");
    if (plugin?.instance?.openDailyNote) {
      await plugin.instance.openDailyNote();
    } else {
      await this.createQuickFile(this.plugin.settings.dailyNote);
    }
  }

  private async createFile(prefix: string) {
    const config =
      prefix === "note"
        ? this.plugin.settings.newNote
        : this.plugin.settings.idea;
    await this.createQuickFile(config);
  }

  private async createQuickFile(config: QuickActionConfig) {
    const fileName = resolveFileName(config.fileNameFormat) + ".md";
    const filePath = config.outputFolder
      ? `${config.outputFolder}/${fileName}`
      : fileName;

    const existing = this.app.vault.getAbstractFileByPath(filePath);
    if (existing) {
      await this.app.workspace.openLinkText(filePath, "", false);
      return;
    }

    let content = "";
    if (config.templateFile) {
      try {
        content = await this.app.vault.adapter.read(config.templateFile);
      } catch (e) {
        console.error("[Sideloom] View: 读取模板文件失败", e);
      }
    }

    await this.ensureFolder(config.outputFolder);
    await this.app.vault.create(filePath, content);
    await this.app.workspace.openLinkText(filePath, "", false);
  }

  private async ensureFolder(folderPath: string) {
    if (!folderPath) return;
    const parts = folderPath.split("/");
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const exists = this.app.vault.getAbstractFileByPath(current);
      if (!exists) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  private async pushCurrentNote() {
    const editor = this.app.workspace.activeEditor?.editor;
    const file = this.app.workspace.activeEditor?.file;
    if (editor && file) {
      const content = editor.getValue();
      if (!content.trim()) {
        new Notice("Sideloom: 当前笔记无内容");
        return;
      }
      const sent = this.plugin.sendNoteSync(file.name, content);
      if (sent) {
        new Notice(`Sideloom: 已推送「${file.name}」`);
      } else {
        new Notice("Sideloom: 未连接 Core，无法推送");
      }
      return;
    }
    new NotePushModal(this.app, this.plugin).open();
  }

  private async createOrOpenFile(fileName: string) {
    const existing = this.app.vault.getAbstractFileByPath(fileName);
    if (!existing) {
      await this.app.vault.create(fileName, "");
    }
    await this.app.workspace.openLinkText(fileName, "", false);
  }

  private async openDashboardPath(path: string) {
    if (!path) return;
    const resolvedPath = this.resolveOpenPath(path);
    const node = this.app.vault.getAbstractFileByPath(resolvedPath);
    if (!node) {
      new Notice(`Sideloom: 未找到「${path}」`);
      return;
    }
    if (node instanceof TFolder) {
      const entry = this.findFolderEntry(node.path);
      if (!entry) {
        new Notice(`Sideloom: 目录「${path}」暂无 Markdown 文件`);
        return;
      }
      await this.app.workspace.openLinkText(entry, "", false);
      return;
    }
    await this.app.workspace.openLinkText(resolvedPath, "", false);
  }

  private resolveOpenPath(path: string): string {
    if (this.app.vault.getAbstractFileByPath(path)) return path;
    if (!path.endsWith(".md") && this.app.vault.getAbstractFileByPath(`${path}.md`)) {
      return `${path}.md`;
    }
    return path;
  }

  private findFolderEntry(folder: string): string | null {
    const candidates = ["README.md", "readme.md", "index.md", "Index.md", "目录.md"];
    for (const name of candidates) {
      const path = folder ? `${folder}/${name}` : name;
      if (this.app.vault.getAbstractFileByPath(path)) return path;
    }
    const prefix = folder ? `${folder}/` : "";
    const recent = this.app.vault.getFiles()
      .filter((file) => file.extension === "md")
      .filter((file) => file.path.startsWith(prefix))
      .sort((a, b) => b.stat.mtime - a.stat.mtime)[0];
    return recent?.path || null;
  }

  // ---- Listeners ----

  private attachListeners() {
    this.attachTaskListeners();

    const taskInput = this.contentEl.querySelector("#sl-task-input") as HTMLInputElement;
    const addBtn = this.contentEl.querySelector("#sl-add-task-btn");
    const taskRefLabel = this.contentEl.querySelector("#sl-task-ref-label") as HTMLInputElement;
    const taskRefValue = this.contentEl.querySelector("#sl-task-ref-value") as HTMLInputElement;
    const taskRefBtn = this.contentEl.querySelector("#sl-task-ref-btn") as HTMLButtonElement;
    const taskRefClear = this.contentEl.querySelector("#sl-task-ref-clear") as HTMLButtonElement;
    const prioritySelect = this.contentEl.querySelector("#sl-task-priority-select") as HTMLSelectElement;
    const dueInput = this.contentEl.querySelector("#sl-task-due") as HTMLInputElement;

    const handleAdd = () => {
      const label = taskInput?.value.trim();
      if (label) {
        const refPath = taskRefValue?.value;
        const fullLabel = refPath ? `${label} [[${refPath}]]` : label;
        this.addTask(fullLabel, (prioritySelect?.value ?? "medium") as TaskItem["priority"], dueInput?.value ?? "");
        if (taskRefValue) taskRefValue.value = "";
        if (taskRefLabel) {
          taskRefLabel.value = "";
          taskRefLabel.title = "";
        }
      }
    };

    addBtn?.addEventListener("click", handleAdd);
    taskInput?.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter") handleAdd();
    });

    const openTaskRefPicker = () => {
      new TaskRefSuggestModal(this.app, (path, title) => {
        if (taskRefValue) taskRefValue.value = path;
        if (taskRefLabel) {
          taskRefLabel.value = title;
          taskRefLabel.title = path;
        }
      }).open();
    };
    taskRefBtn?.addEventListener("click", openTaskRefPicker);
    taskRefLabel?.addEventListener("click", openTaskRefPicker);
    taskRefLabel?.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openTaskRefPicker();
      }
    });
    taskRefClear?.addEventListener("click", () => {
      if (taskRefValue) taskRefValue.value = "";
      if (taskRefLabel) {
        taskRefLabel.value = "";
        taskRefLabel.title = "";
      }
    });

    this.contentEl.querySelector("#sl-file-select")?.addEventListener("change", (e) => {
      const value = (e.target as HTMLSelectElement).value;
      if (value) this.switchFile(value);
    });

    this.contentEl.querySelector("#sl-new-list-btn")?.addEventListener("click", () => {
      new NewListModal(this.app, (name) => {
        if (name.trim()) this.createTaskFile(name.trim());
      }).open();
    });

    this.contentEl.querySelector("#sl-push-btn")?.addEventListener("click", async () => {
      await this.pushAllFiles();
    });

    this.contentEl.querySelector("#sl-device-btn")?.addEventListener("click", () => {
      new DeviceManagerModal(this.app, this.plugin).open();
    });

    this.contentEl.querySelector("#sl-qr-btn")?.addEventListener("click", () => {
      if (this.plugin.coreConnected) {
        new QRModal(this.app, this.plugin).open();
      } else {
        this.plugin.connectCore();
      }
    });

    this.contentEl.querySelector("#sl-sort-btn")?.addEventListener("click", () => {
      const order: SortKey[] = ["default", "priority", "due"];
      const idx = order.indexOf(this.activeSort);
      this.activeSort = order[(idx + 1) % order.length];
      this.refreshTaskList();
      const sortLabel: Record<SortKey, string> = { default: "默认", priority: "优先级", due: "截止日期" };
      const btn = this.contentEl.querySelector("#sl-sort-btn");
      if (btn) btn.textContent = `排序: ${sortLabel[this.activeSort]} ↕`;
    });

    this.contentEl.querySelectorAll("[data-summary-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const filter = (btn as HTMLElement).dataset.summaryFilter as FilterKey;
        this.activeFilter = filter;
        this.contentEl.querySelectorAll(".sl-filter-btn").forEach((b) => {
          const filterBtn = b as HTMLElement;
          filterBtn.classList.toggle("active", filterBtn.dataset.filter === filter);
        });
        this.refreshTaskList();
      });
    });

    this.contentEl.querySelectorAll("[data-open-path]:not(.sl-task-ref)").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if ((btn as HTMLButtonElement).disabled) return;
        const path = (btn as HTMLElement).dataset.openPath;
        if (path) await this.openDashboardPath(path);
      });
    });

    this.contentEl.querySelectorAll(".sl-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const filter = (btn as HTMLElement).dataset.filter as FilterKey;
        this.activeFilter = filter;
        this.contentEl.querySelectorAll(".sl-filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.refreshTaskList();
      });
    });

    this.contentEl.querySelectorAll(".sl-action-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const el = e.currentTarget as HTMLElement;
        el.style.transform = "scale(0.95)";
        setTimeout(() => { el.style.transform = ""; }, 150);

        const action = el.dataset.action;
        switch (action) {
          case "daily-note": await this.openDailyNote(); break;
          case "new-file": await this.createFile("note"); break;
          case "capture-idea": await this.createFile("idea"); break;
          case "push-note": await this.pushCurrentNote(); break;
        }
      });
    });

    this.contentEl.querySelectorAll("[data-action]:not(.sl-action-btn)").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = (btn as HTMLElement).dataset.action;
        switch (action) {
          case "daily-note": await this.openDailyNote(); break;
        }
      });
    });

    this.contentEl.querySelectorAll(".sl-card").forEach((card) => {
      (card as HTMLElement).addEventListener("mousemove", function (this: HTMLElement, e: MouseEvent) {
        const rect = this.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        this.style.setProperty("--mouse-x", x + "%");
        this.style.setProperty("--mouse-y", y + "%");
      });
    });
  }

  private attachTaskListeners() {
    let draggedId: string | null = null;
    let draggedOverId: string | null = null;

    this.contentEl.querySelectorAll(".sl-task-item").forEach((item) => {
      const el = item as HTMLElement;

      el.addEventListener("dragstart", (e) => {
        draggedId = el.dataset.id || null;
        el.classList.add("sl-dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", el.dataset.id || "");
        }
      });

      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        draggedOverId = el.dataset.id || null;
        this.contentEl.querySelectorAll(".sl-task-item").forEach((i) => i.classList.remove("sl-drag-over"));
        el.classList.add("sl-drag-over");
      });

      el.addEventListener("drop", async (e) => {
        e.preventDefault();
        el.classList.remove("sl-drag-over");
        if (draggedId && draggedOverId && draggedId !== draggedOverId) {
          await this.reorderTask(draggedId, draggedOverId);
        }
      });

      el.addEventListener("dragend", () => {
        draggedId = null;
        draggedOverId = null;
        this.contentEl.querySelectorAll(".sl-task-item").forEach((i) => {
          i.classList.remove("sl-dragging");
          i.classList.remove("sl-drag-over");
        });
      });

      el.addEventListener("keydown", (e: KeyboardEvent) => {
        const id = el.dataset.id;
        if (!id) return;
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          new ConfirmDeleteModal(this.app, () => this.deleteTask(id)).open();
        }
      });
    });

    this.contentEl.querySelectorAll("[data-toggle-task]").forEach((checkbox) => {
      const toggle = async (e: Event) => {
        e.stopPropagation();
        const id = (checkbox as HTMLElement).dataset.toggleTask;
        if (id) await this.toggleTask(id);
      };
      checkbox.addEventListener("click", toggle);
      checkbox.addEventListener("keydown", (e: Event) => {
        const ke = e as KeyboardEvent;
        if (ke.key === "Enter" || ke.key === " ") {
          e.preventDefault();
          toggle(e);
        }
      });
    });

    this.contentEl.querySelectorAll(".sl-task-ref").forEach((ref) => {
      ref.addEventListener("click", async (e) => {
        e.stopPropagation();
        const path = (ref as HTMLElement).dataset.openPath;
        if (path) await this.openDashboardPath(path);
      });
    });

    this.contentEl.querySelectorAll(".sl-task-edit").forEach((edit) => {
      edit.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (edit as HTMLElement).dataset.edit;
        if (id) this.startEditTask(id);
      });
    });

    this.contentEl.querySelectorAll(".sl-task-subtask").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (btn as HTMLElement).dataset.addSubtask;
        if (id) {
          const parent = this.tasks.find((task) => task.id === id) ?? null;
          new NewSubtaskModal(this.app, parent, (label, refPath, priority, due) => this.addSubtask(id, label, refPath, priority, due)).open();
        }
      });
    });

    this.contentEl.querySelectorAll(".sl-task-delete").forEach((del) => {
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (del as HTMLElement).dataset.delete;
        if (id) new ConfirmDeleteModal(this.app, () => this.deleteTask(id)).open();
      });
    });

    this.contentEl.querySelectorAll(".sl-task-archive").forEach((arc) => {
      arc.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = (arc as HTMLElement).dataset.archive;
        if (id) this.archiveTask(id);
      });
    });

    // Keyboard navigation for filter tabs
    const filterBar = this.contentEl.querySelector(".sl-filter-bar");
    filterBar?.addEventListener("keydown", (e: Event) => {
      const ke = e as KeyboardEvent;
      const target = e.target as HTMLElement;
      if (!target.classList.contains("sl-filter-btn")) return;
      const btns = Array.from(filterBar.querySelectorAll(".sl-filter-btn")) as HTMLElement[];
      const idx = btns.indexOf(target);

      if (ke.key === "ArrowRight" || ke.key === "ArrowLeft") {
        e.preventDefault();
        const next = ke.key === "ArrowRight"
          ? (idx + 1) % btns.length
          : (idx - 1 + btns.length) % btns.length;
        btns[next].focus();
      } else if (ke.key === "Enter" || ke.key === " ") {
        e.preventDefault();
        target.click();
      }
    });
  }

  // ---- Time ----

  private updateTime() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, "0");
    const m = String(now.getMinutes()).padStart(2, "0");
    const s = String(now.getSeconds()).padStart(2, "0");

    const clock = this.contentEl.querySelector("#sl-clock");
    if (clock) {
      clock.innerHTML = `${h}:${m}<span class="sl-clock-seconds">:${s}</span>`;
    }

    const dateEl = this.contentEl.querySelector("#sl-date");
    if (dateEl) {
      dateEl.textContent = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAYS[now.getDay()]}`;
    }

    const lunarEl = this.contentEl.querySelector("#sl-lunar");
    if (lunarEl) {
      try {
        const lunarInfo = getLunarInfo(now);
        lunarEl.textContent = lunarInfo;
      } catch {
        lunarEl.textContent = "";
      }
    }

    const hourAngle = ((now.getHours() % 12) + now.getMinutes() / 60) * 30;
    const minAngle = (now.getMinutes() + now.getSeconds() / 60) * 6;
    const secAngle = now.getSeconds() * 6;

    this.setAnalogHand("sl-analog-h", hourAngle, 16);
    this.setAnalogHand("sl-analog-m", minAngle, 22);
    this.setAnalogHand("sl-analog-s", secAngle, 24);
  }

  private setAnalogHand(id: string, angle: number, len: number) {
    const el = this.contentEl.querySelector(`#${id}`) as SVGLineElement;
    if (!el) return;
    const rad = ((angle - 90) * Math.PI) / 180;
    const x = 32 + len * Math.cos(rad);
    const y = 32 + len * Math.sin(rad);
    el.setAttribute("x2", String(x));
    el.setAttribute("y2", String(y));
  }

  // ---- QR Code ----

  // ---- Helpers ----

  private priorityLabel(p: TaskItem["priority"]): string {
    return { high: "高", medium: "中", low: "低" }[p];
  }

  private isChildDueInvalid(childDue: string, parentDue: string): boolean {
    return !!childDue && !!parentDue && childDue > parentDue;
  }

  private findChildrenBeyondDue(task: TaskItem, parentDue: string): TaskItem[] {
    if (!parentDue) return [];
    return task.children.filter((child: TaskItem) => !!child.due && child.due > parentDue);
  }

  private escapeHtml(text: string): string {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }
}

class NewListModal extends Modal {
  private onSubmit: (name: string) => void;

  constructor(app: any, onSubmit: (name: string) => void) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "新建清单" });

    let name = "";
    new Setting(contentEl)
      .setName("清单名称")
      .addText((text) => {
        text.setPlaceholder("例如: 工作、学习、生活...")
          .onChange((value) => { name = value; });
        text.inputEl.addEventListener("keydown", (e: KeyboardEvent) => {
          if (e.key === "Enter") {
            this.onSubmit(name);
            this.close();
          }
        });
        if (window.matchMedia("(min-width: 769px)").matches) {
          setTimeout(() => text.inputEl.focus(), 10);
        }
      });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("取消").onClick(() => this.close()))
      .addButton((btn) =>
        btn.setButtonText("创建")
          .setCta()
          .onClick(() => {
            this.onSubmit(name);
            this.close();
          })
      );
  }

  onClose() {
    this.contentEl.empty();
  }
}

class NewSubtaskModal extends Modal {
  private parentTask: TaskItem | null;
  private onSubmit: (label: string, refPath: string, priority: TaskItem["priority"], due: string) => void;

  constructor(app: App, parentTask: TaskItem | null, onSubmit: (label: string, refPath: string, priority: TaskItem["priority"], due: string) => void) {
    super(app);
    this.parentTask = parentTask;
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("sl-edit-task-modal");
    contentEl.createEl("h3", { text: "新增子任务" });
    if (this.parentTask?.due) {
      contentEl.createEl("p", {
        text: `父任务截止日期：${this.parentTask.due}，子任务不能晚于该日期`,
        cls: "sl-edit-task-parent sl-edit-task-note",
      });
    }

    let label = "";
    let refPath = "";

    const nameRow = contentEl.createDiv({ cls: "sl-edit-task-field" });
    nameRow.createEl("label", { text: "子任务内容" });
    const nameInput = nameRow.createEl("textarea", { cls: "sl-edit-task-name" });
    nameInput.rows = 3;
    nameInput.maxLength = 200;
    nameInput.addEventListener("input", () => { label = nameInput.value; });

    const refRow = contentEl.createDiv({ cls: "sl-edit-task-field" });
    refRow.createEl("label", { text: "关联文档" });
    const refPicker = refRow.createDiv({ cls: "sl-edit-task-ref" });
    const refLabel = refPicker.createEl("input", {
      type: "text",
      placeholder: "未选择关联文档",
    });
    refLabel.readOnly = true;
    const browseBtn = refPicker.createEl("button", { text: "浏览" });
    const clearBtn = refPicker.createEl("button", { text: "清除" });
    const openRefPicker = () => {
      new TaskRefSuggestModal(this.app, (path, title) => {
        refPath = path;
        refLabel.value = title;
        refLabel.title = path;
      }).open();
    };
    refLabel.addEventListener("click", openRefPicker);
    browseBtn.addEventListener("click", openRefPicker);
    clearBtn.addEventListener("click", () => {
      refPath = "";
      refLabel.value = "";
      refLabel.title = "";
    });

    const metaRow = contentEl.createDiv({ cls: "sl-edit-task-meta" });
    const priorityField = metaRow.createDiv({ cls: "sl-edit-task-field" });
    priorityField.createEl("label", { text: "优先级" });
    const prioritySelect = priorityField.createEl("select");
    [["medium", "中"], ["high", "高"], ["low", "低"]].forEach(([value, labelText]) => {
      const option = prioritySelect.createEl("option", { text: labelText });
      option.value = value;
    });

    const dueField = metaRow.createDiv({ cls: "sl-edit-task-field" });
    dueField.createEl("label", { text: "截止日期" });
    const dueInput = dueField.createEl("input", { type: "date" });
    if (this.parentTask?.due) {
      dueInput.max = this.parentTask.due;
      dueInput.value = this.parentTask.due;
    } else {
      dueInput.value = new Date().toISOString().slice(0, 10);
    }

    const actions = contentEl.createDiv({ cls: "sl-edit-task-actions" });
    const addBtn = actions.createEl("button", { text: "添加", cls: "mod-cta" });
    const cancelBtn = actions.createEl("button", { text: "取消" });

    const handleSubmit = () => {
      const trimmed = label.trim();
      if (!trimmed) {
        new Notice("Sideloom: 子任务内容不能为空");
        return;
      }
      this.onSubmit(trimmed, refPath, prioritySelect.value as TaskItem["priority"], dueInput.value);
      this.close();
    };

    addBtn.addEventListener("click", handleSubmit);
    cancelBtn.addEventListener("click", () => this.close());
    nameInput.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape") this.close();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleSubmit();
      }
    });

    window.setTimeout(() => nameInput.focus(), 0);
  }

  onClose() {
    this.contentEl.empty();
  }
}

interface EditTaskDraft {
  label: string;
  refPath: string;
  priority: TaskItem["priority"];
  due: string;
}

class EditTaskModal extends Modal {
  private task: TaskItem;
  private parent: TaskItem | null;
  private onSave: (draft: EditTaskDraft) => Promise<boolean>;
  private onClosed: () => void;

  constructor(app: App, task: TaskItem, parent: TaskItem | null, onSave: (draft: EditTaskDraft) => Promise<boolean>, onClosed: () => void) {
    super(app);
    this.task = task;
    this.parent = parent;
    this.onSave = onSave;
    this.onClosed = onClosed;
  }

  onOpen() {
    const { contentEl } = this;
    this.modalEl.addClass("sl-edit-task-modal-shell");
    contentEl.addClass("sl-edit-task-modal");
    contentEl.createEl("h3", { text: this.parent ? "编辑子任务" : "编辑任务" });
    if (this.parent) {
      contentEl.createEl("p", {
        text: `父任务：${this.extractTaskDisplay(this.parent.label).text}`,
        cls: "sl-edit-task-parent",
      });
      if (this.parent.due) {
        contentEl.createEl("p", {
          text: `父任务截止日期：${this.parent.due}，子任务不能晚于该日期`,
          cls: "sl-edit-task-parent sl-edit-task-note",
        });
      }
    }

    const display = this.extractTaskDisplay(this.task.label);
    const ref = display.refs[0];

    const nameRow = contentEl.createDiv({ cls: "sl-edit-task-field" });
    nameRow.createEl("label", { text: "任务名称" });
    const nameInput = nameRow.createEl("textarea", { cls: "sl-edit-task-name" });
    nameInput.value = display.text;
    nameInput.rows = 3;
    nameInput.maxLength = 200;

    const refRow = contentEl.createDiv({ cls: "sl-edit-task-field" });
    refRow.createEl("label", { text: "关联文档" });
    const refPicker = refRow.createDiv({ cls: "sl-edit-task-ref" });
    const refLabel = refPicker.createEl("input", {
      type: "text",
      placeholder: "未选择关联文档",
    });
    refLabel.readOnly = true;
    refLabel.value = ref?.title ?? "";
    refLabel.title = ref?.path ?? "";
    let refPath = ref?.path ?? "";
    const browseBtn = refPicker.createEl("button", { text: "浏览" });
    const clearBtn = refPicker.createEl("button", { text: "清除" });
    const openRefPicker = () => {
      new TaskRefSuggestModal(this.app, (path, title) => {
        refPath = path;
        refLabel.value = title;
        refLabel.title = path;
      }).open();
    };
    refLabel.addEventListener("click", openRefPicker);
    browseBtn.addEventListener("click", openRefPicker);
    clearBtn.addEventListener("click", () => {
      refPath = "";
      refLabel.value = "";
      refLabel.title = "";
    });

    const metaRow = contentEl.createDiv({ cls: "sl-edit-task-meta" });
    const priorityField = metaRow.createDiv({ cls: "sl-edit-task-field" });
    priorityField.createEl("label", { text: "优先级" });
    const prioritySelect = priorityField.createEl("select");
    [["high", "高"], ["medium", "中"], ["low", "低"]].forEach(([value, labelText]) => {
      const option = prioritySelect.createEl("option", { text: labelText });
      option.value = value;
      option.selected = this.task.priority === value;
    });

    const dueField = metaRow.createDiv({ cls: "sl-edit-task-field" });
    dueField.createEl("label", { text: "截止日期" });
    const dueInput = dueField.createEl("input", { type: "date" });
    dueInput.value = this.task.due;
    if (this.parent?.due) {
      dueInput.max = this.parent.due;
    }

    const actions = contentEl.createDiv({ cls: "sl-edit-task-actions" });
    const saveBtn = actions.createEl("button", { text: "保存", cls: "mod-cta" });
    const cancelBtn = actions.createEl("button", { text: "取消" });
    saveBtn.addEventListener("click", async () => {
      const label = nameInput.value.trim();
      if (!label) {
        new Notice("Sideloom: 任务名称不能为空");
        return;
      }
      saveBtn.disabled = true;
      const saved = await this.onSave({
        label,
        refPath,
        priority: prioritySelect.value as TaskItem["priority"],
        due: dueInput.value,
      });
      saveBtn.disabled = false;
      if (saved) this.close();
    });
    cancelBtn.addEventListener("click", () => this.close());
    nameInput.addEventListener("keydown", async (e: KeyboardEvent) => {
      if (e.key === "Escape") this.close();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        saveBtn.click();
      }
    });

    window.setTimeout(() => nameInput.focus(), 0);
  }

  onClose() {
    this.onClosed();
    this.contentEl.empty();
  }

  private extractTaskDisplay(label: string): { text: string; refs: { title: string; path: string }[] } {
    const refs: { title: string; path: string }[] = [];
    const text = label
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, rawPath: string, alias?: string) => {
        const path = rawPath.trim();
        const title = (alias || path.split("/").pop() || path).replace(/\.md$/i, "").trim();
        refs.push({ title, path });
        return "";
      })
      .replace(/\s{2,}/g, " ")
      .trim();
    return {
      text: text || label,
      refs,
    };
  }
}

interface TaskRefCandidate {
  title: string;
  path: string;
  fullPath: string;
}

class TaskRefSuggestModal extends FuzzySuggestModal<TaskRefCandidate> {
  private onSelect: (path: string, title: string) => void;

  constructor(app: App, onSelect: (path: string, title: string) => void) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("搜索关联文档...");
  }

  getItems(): TaskRefCandidate[] {
    return this.app.vault.getFiles()
      .filter((f) => f.extension === "md")
      .filter((f) => !f.path.includes(".obsidian/"))
      .sort((a, b) => a.path.localeCompare(b.path, "zh-CN"))
      .map((f) => ({
        title: f.basename,
        path: f.path.replace(/\.md$/i, ""),
        fullPath: f.path,
      }));
  }

  getItemText(item: TaskRefCandidate): string {
    return `${item.title} ${item.fullPath}`;
  }

  onChooseItem(item: TaskRefCandidate): void {
    this.onSelect(item.path, item.title);
  }
}

class ConfirmDeleteModal extends Modal {
  private onConfirm: () => void;

  constructor(app: any, onConfirm: () => void) {
    super(app);
    this.onConfirm = onConfirm;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("sl-confirm-modal");
    contentEl.createEl("h3", { text: "Sideloom" });
    contentEl.createEl("p", { text: "确定要删除此待办事项吗？" });
    contentEl.createEl("p", { text: "此操作不可撤销", cls: "sl-confirm-hint" });

    const btnRow = contentEl.createDiv({ cls: "sl-confirm-btns" });
    
    const cancelBtn = btnRow.createEl("button", { text: "取消", cls: "sl-confirm-cancel" });
    cancelBtn.addEventListener("click", () => this.close());

    const confirmBtn = btnRow.createEl("button", { text: "确认删除", cls: "sl-confirm-delete" });
    confirmBtn.addEventListener("click", () => {
      this.onConfirm();
      this.close();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}

interface DeviceItem {
  id: string;
  name: string;
  role: string;
  online: boolean;
  pairedAt: string;
  lastOnlineAt?: string;
}

class DeviceManagerModal extends Modal {
  private plugin: SideloomPlugin;
  private listEl!: HTMLElement;
  private cleanupBtn!: HTMLButtonElement;

  constructor(app: any, plugin: SideloomPlugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.addClass("sl-device-modal");
    contentEl.createEl("h3", { text: "设备管理" });

    const header = contentEl.createDiv({ cls: "sl-device-modal-header" });
    header.createEl("p", { text: "已配对设备列表", cls: "sl-device-modal-sub" });
    this.cleanupBtn = header.createEl("button", {
      text: "🧹 清理离线设备",
      cls: "sl-device-cleanup-btn",
    });
    this.cleanupBtn.addEventListener("click", () => this._cleanup());

    this.listEl = contentEl.createDiv({ cls: "sl-device-list" });
    await this._load();
  }

  private get _httpBase(): string {
    return (this.plugin.settings.coreUrl || "ws://localhost:30001/ws")
      .replace(/^ws/, "http")
      .replace(/\/ws$/, "");
  }

  private async _load() {
    this.listEl.empty();
    this.listEl.createEl("div", { text: "加载中...", cls: "sl-device-loading" });

    try {
      const resp = await fetch(`${this._httpBase}/api/clients`);
      if (!resp.ok) {
        this.listEl.empty();
        this.listEl.createEl("div", { text: "无法连接 Core", cls: "sl-device-error" });
        return;
      }
      const { clients } = (await resp.json()) as { clients: DeviceItem[] };
      this._render(clients);
    } catch (e) {
      console.error("[Sideloom] DeviceManagerModal: 获取设备列表失败", e);
      this.listEl.empty();
      this.listEl.createEl("div", { text: "无法连接 Core", cls: "sl-device-error" });
    }
  }

  private _render(clients: DeviceItem[]) {
    this.listEl.empty();
    if (clients.length === 0) {
      this.listEl.createEl("div", { text: "暂无已配对设备", cls: "sl-device-empty" });
      this.cleanupBtn.disabled = true;
      return;
    }

    // 在线在前，离线在后；同组按 lastOnlineAt/pairedAt 倒序
    const sortByTime = (a: DeviceItem, b: DeviceItem) => {
      const ta = new Date(a.lastOnlineAt || a.pairedAt).getTime();
      const tb = new Date(b.lastOnlineAt || b.pairedAt).getTime();
      return tb - ta;
    };
    const online = clients.filter((c) => c.online).sort(sortByTime);
    const offline = clients.filter((c) => !c.online).sort(sortByTime);

    this.cleanupBtn.disabled = offline.length === 0;

    if (online.length > 0) {
      this._renderGroup(`在线 (${online.length})`, online, "online");
    }
    if (offline.length > 0) {
      this._renderGroup(`离线 (${offline.length})`, offline, "offline");
    }
  }

  private _renderGroup(title: string, items: DeviceItem[], cls: string) {
    const groupHeader = this.listEl.createDiv({ cls: `sl-device-group-header ${cls}` });
    groupHeader.createEl("span", { text: title });

    for (const c of items) {
      const row = this.listEl.createDiv({ cls: "sl-device-row" });
      row.createEl("span", { cls: `sl-device-row-dot ${c.online ? "on" : "off"}` });
      row.createEl("span", { text: c.name, cls: "sl-device-row-name" });
      row.createEl("span", { text: c.role, cls: "sl-device-row-role" });
      row.createEl("span", {
        text: this._formatTime(c),
        cls: "sl-device-row-date",
      });

      const removeBtn = row.createEl("button", { text: "移除", cls: "sl-device-remove" });
      removeBtn.addEventListener("click", async () => {
        try {
          const delResp = await fetch(`${this._httpBase}/api/clients/${c.id}`, {
            method: "DELETE",
          });
          if (delResp.ok) {
            new Notice(`Sideloom: 已移除「${c.name}」`);
            await this._load();
          } else {
            new Notice("Sideloom: 移除设备失败");
          }
        } catch (e) {
          console.error("[Sideloom] DeviceManagerModal: 移除失败", e);
          new Notice("Sideloom: 移除设备失败");
        }
      });
    }
  }

  private _formatTime(c: DeviceItem): string {
    if (c.online) return "在线中";
    const ref = c.lastOnlineAt || c.pairedAt;
    if (!ref) return "";
    const diffMs = Date.now() - new Date(ref).getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes} 分钟前`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} 小时前`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} 天前`;
    return ref.slice(0, 10);
  }

  private async _cleanup() {
    this.cleanupBtn.disabled = true;
    try {
      const resp = await fetch(`${this._httpBase}/api/clients/cleanup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ olderThanDays: null }),
      });
      if (!resp.ok) {
        new Notice("Sideloom: 清理失败");
        return;
      }
      const { removed } = await resp.json();
      new Notice(`Sideloom: 已清理 ${removed} 个离线设备`);
      await this._load();
    } catch (e) {
      console.error("[Sideloom] DeviceManagerModal: 清理失败", e);
      new Notice("Sideloom: 清理失败");
    } finally {
      this.cleanupBtn.disabled = false;
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

function getLanIPs(): string[] {
  const ips: string[] = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const addrs = interfaces[name];
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  return ips;
}

class QRModal extends Modal {
  private plugin: SideloomPlugin;
  private img!: HTMLImageElement;
  private codeEl!: HTMLElement;
  private refreshBtn!: HTMLButtonElement;

  constructor(app: App, plugin: SideloomPlugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.addClass("sl-qr-modal");
    contentEl.createEl("h3", { text: "扫码连接手机端" });

    this.img = contentEl.createEl("img", { cls: "sl-qr-modal-img" });

    const codeBox = contentEl.createDiv({ cls: "sl-pair-code-box" });
    codeBox.createEl("span", { text: "配对码", cls: "sl-pair-code-label" });
    this.codeEl = codeBox.createEl("div", { cls: "sl-pair-code", text: "------" });

    this.refreshBtn = contentEl.createEl("button", {
      text: "🔄 刷新配对码",
      cls: "sl-pair-refresh-btn",
    });
    this.refreshBtn.addEventListener("click", () => this._regenerate());

    contentEl.createEl("p", {
      text: "使用手机扫码或在 Display 中手动输入配对码",
      cls: "sl-qr-modal-hint",
    });

    await this._loadQR();
  }

  private get _httpBase(): string {
    return this.plugin.settings.coreUrl.replace(/^ws/, "http").replace(/\/ws$/, "");
  }

  private async _loadQR() {
    if (!this.plugin.coreConnected) {
      this.img.src = "";
      this.codeEl.textContent = "Core 未连接";
      this.refreshBtn.disabled = true;
      return;
    }

    try {
      const resp = await fetch(`${this._httpBase}/api/pairing-code`);
      if (!resp.ok) {
        this.codeEl.textContent = "获取失败";
        return;
      }
      const { code } = await resp.json();
      this._renderCode(code);
      await this._renderQR(code);
    } catch (e) {
      console.error("[Sideloom] QRModal: 获取配对码失败", e);
      this.codeEl.textContent = "获取失败";
    }
  }

  private async _regenerate() {
    if (!this.plugin.coreConnected) return;
    this.refreshBtn.disabled = true;
    try {
      const resp = await fetch(`${this._httpBase}/api/pairing-code/regenerate`, {
        method: "POST",
      });
      if (!resp.ok) {
        new Notice("Sideloom: 刷新配对码失败");
        return;
      }
      const { code } = await resp.json();
      this._renderCode(code);
      await this._renderQR(code);
      new Notice("Sideloom: 配对码已刷新");
    } catch (e) {
      console.error("[Sideloom] QRModal: 刷新配对码失败", e);
      new Notice("Sideloom: 刷新配对码失败");
    } finally {
      this.refreshBtn.disabled = false;
    }
  }

  private _renderCode(code: string) {
    const formatted = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
    this.codeEl.textContent = formatted;
  }

  private async _renderQR(code: string) {
    let coreParam: string;
    const coreHost = this.plugin.settings.coreUrl
      .replace(/^ws:\/\//, "")
      .replace(/\/ws$/, "");

    const localhostMatch = coreHost.match(/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/);
    if (localhostMatch) {
      const port = localhostMatch[2] || ":30001";
      const ips = getLanIPs();
      if (ips.length > 0) {
        coreParam = ips.map((ip) => `${ip}${port}`).join(",");
      } else {
        coreParam = coreHost;
      }
    } else {
      coreParam = coreHost;
    }

    const qrUrl = `${this.plugin.settings.displayUrl}/#/?pair=1&core=${encodeURIComponent(coreParam)}&code=${code}`;
    try {
      const dataUri = await QRCode.toDataURL(qrUrl, {
        width: 200,
        margin: 1,
        color: { dark: "#2e3338", light: "#fff" },
      });
      this.img.src = dataUri;
    } catch {
      this.img.src = "";
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

class NotePushModal extends FuzzySuggestModal<string> {
  private plugin: SideloomPlugin;

  constructor(app: App, plugin: SideloomPlugin) {
    super(app);
    this.plugin = plugin;
    this.setPlaceholder("搜索笔记推送到手机...");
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
    this.app.vault.adapter.read(item).then((content) => {
      if (!content.trim()) {
        new Notice("Sideloom: 该笔记无内容");
        return;
      }
      const sent = this.plugin.sendNoteSync(item, content);
      if (sent) {
        new Notice(`Sideloom: 已推送「${item}」`);
      } else {
        new Notice("Sideloom: 未连接 Core，无法推送");
      }
    });
  }
}
