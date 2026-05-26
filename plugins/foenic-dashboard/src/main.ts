import { Plugin, Notice } from 'obsidian';
import type { AutoArchiveSettings } from './types';
import { BOARD_VIEW_TYPE, ARCHIVE_VIEW_TYPE } from './constants';
import { BoardDataManager } from './board/BoardData';
import { BoardView } from './board/BoardView';
import { ArchiveView } from './archive/ArchiveView';
import { FoenicDashboardSettingTab, DEFAULT_SETTINGS } from './settings';

export default class FoenicDashboardPlugin extends Plugin {
  settings: AutoArchiveSettings = DEFAULT_SETTINGS;
  private boardData: BoardDataManager | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    // 初始化数据管理器
    this.boardData = new BoardDataManager(this.app);

    // 注册看板视图
    this.registerView(BOARD_VIEW_TYPE, (leaf) => new BoardView(leaf, this.boardData!));

    // 注册归档视图
    this.registerView(ARCHIVE_VIEW_TYPE, (leaf) => new ArchiveView(leaf, this.boardData!));

    // 命令：打开任务看板
    this.addCommand({
      id: 'open-task-board',
      name: '打开任务看板',
      callback: () => this.activateBoardView(),
    });

    // 命令：归档当前看板
    this.addCommand({
      id: 'archive-board',
      name: '归档当前看板',
      callback: () => this.archiveCurrentBoard(),
    });

    // 命令：打开归档历史
    this.addCommand({
      id: 'open-archive-history',
      name: '打开归档历史',
      callback: () => this.activateArchiveView(),
    });

    // 侧边栏图标
    this.addRibbonIcon('list-checks', '任务清单', () => this.activateBoardView());

    // 设置页
    this.addSettingTab(new FoenicDashboardSettingTab(this.app, this));
  }

  onunload(): void {
    this.boardData = null;
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private async activateBoardView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(BOARD_VIEW_TYPE)[0];
    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        await rightLeaf.setViewState({ type: BOARD_VIEW_TYPE, active: true });
        leaf = rightLeaf;
      }
    }
    if (leaf) {
      workspace.revealLeaf(leaf);
    }
  }

  private async activateArchiveView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(ARCHIVE_VIEW_TYPE)[0];
    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        await rightLeaf.setViewState({ type: ARCHIVE_VIEW_TYPE, active: true });
        leaf = rightLeaf;
      }
    }
    if (leaf) {
      workspace.revealLeaf(leaf);
    }
  }

  private async archiveCurrentBoard(): Promise<void> {
    if (!this.boardData) return;
    try {
      const data = await this.boardData.loadBoard();
      const filename = await this.boardData.archiveBoard(data);
      new Notice(`已归档至 ${filename}`);
    } catch (err) {
      new Notice('归档失败：' + String(err));
    }
  }
}
