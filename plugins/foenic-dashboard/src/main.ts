import { Plugin, Notice } from 'obsidian';
import type { FoenicDashboardSettings, LastGatewayPush } from './types';
import { BOARD_VIEW_TYPE, ARCHIVE_VIEW_TYPE } from './constants';
import { BoardDataManager } from './board/BoardData';
import { BoardView } from './board/BoardView';
import { ArchiveView } from './archive/ArchiveView';
import { FoenicDashboardSettingTab, settingsV1ToV2 } from './settings';
import { DEFAULT_SETTINGS } from './settings-defaults';
import { GatewayService } from './gateway/GatewayService';

export default class FoenicDashboardPlugin extends Plugin {
  settings: FoenicDashboardSettings = DEFAULT_SETTINGS;
  boardData: BoardDataManager | null = null;
  gatewayService: GatewayService | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.boardData = new BoardDataManager(this.app);
    this.gatewayService = new GatewayService(this.settings, this.boardData);

    this.registerView(BOARD_VIEW_TYPE, (leaf) => new BoardView(leaf, this.boardData!, this));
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

    // 命令：推送到 Sideloom
    this.addCommand({
      id: 'push-current-board-to-sideloom',
      name: '推送当前看板到 Sideloom',
      callback: () => this.pushToGateway(),
    });

    // 侧边栏图标
    this.addRibbonIcon('list-checks', '任务清单', () => this.activateBoardView());

    // 设置页
    this.addSettingTab(new FoenicDashboardSettingTab(this.app, this));
  }

  onunload(): void {
    this.boardData = null;
    this.gatewayService = null;
  }

  async loadSettings(): Promise<void> {
    const raw = (await this.loadData()) || {};
    const legacy = raw as any;
    this.settings = settingsV1ToV2(
      { enabled: legacy.enabled, time: legacy.time },
      raw,
    );
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.gatewayService?.updateSettings(this.settings);
  }

  /** 设置页按钮：注册 Producer */
  async registerProducer(): Promise<{ clientId: string; token: string } | null> {
    return this.gatewayService?.registerProducer() ?? null;
  }

  /** 设置页按钮：测试连接 */
  async testGatewayConnection(): Promise<boolean> {
    return this.gatewayService?.testConnection() ?? false;
  }

  private async pushToGateway(): Promise<void> {
    if (!this.gatewayService) {
      new Notice('Gateway 服务未就绪');
      return;
    }
    const result = await this.gatewayService.pushCurrentBoard();
    if (result) {
      this.settings.lastGatewayPush = result;
      await this.saveSettings();
    }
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