import { ItemView, WorkspaceLeaf, Notice } from 'obsidian';
import type { BoardData, LastGatewayPush } from '../types';
import { BOARD_VIEW_TYPE, ARCHIVE_VIEW_TYPE } from '../constants';
import { BoardDataManager } from './BoardData';
import { BoardRenderer } from './BoardRenderer';
import type FoenicDashboardPlugin from '../main';

export class BoardView extends ItemView {
  private boardData: BoardDataManager;
  private plugin: FoenicDashboardPlugin;
  private renderer: BoardRenderer | null = null;
  private data: BoardData | null = null;

  constructor(leaf: WorkspaceLeaf, boardData: BoardDataManager, plugin: FoenicDashboardPlugin) {
    super(leaf);
    this.boardData = boardData;
    this.plugin = plugin;
  }

  getViewType(): string { return BOARD_VIEW_TYPE; }
  getDisplayText(): string { return '任务清单'; }
  getIcon(): string { return 'list-checks'; }

  async onOpen(): Promise<void> {
    this.containerEl.empty();
    this.containerEl.classList.add('foenic-dashboard');

    this.data = await this.boardData.loadBoard();

    this.renderer = new BoardRenderer(
      this.containerEl,
      this.data,
      async (data) => {
        await this.boardData.saveBoard(data);
      },
      async () => {
        if (!this.data) return;
        try {
          const filename = await this.boardData.archiveBoard(this.data);
          new Notice(`已归档至 ${filename}`);
        } catch (err) {
          new Notice('归档失败：' + String(err));
        }
      },
      () => this.openArchiveView(),
      () => this.openSettings(),
    );

    this.renderer.setGatewayStatus(
      this.plugin.settings.gateway.enabled,
      this.plugin.settings.lastGatewayPush,
    );

    this.renderer.render();

    this.registerDomEvent(this.containerEl, 'keydown', (e) => {
      this.renderer?.handleKeyDown(e);
    });

    this.registerDomEvent(document, 'mouseup', () => {
      this.renderer?.endDrag();
    });
  }

  async onClose(): Promise<void> {
    this.renderer?.destroy();
    this.renderer = null;
  }

  private openArchiveView(): void {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(ARCHIVE_VIEW_TYPE)[0];
    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        rightLeaf.setViewState({ type: ARCHIVE_VIEW_TYPE, active: true });
        leaf = rightLeaf;
      }
    }
    if (leaf) workspace.revealLeaf(leaf);
  }

  private openSettings(): void {
    (this.app as any).setting.open();
    (this.app as any).setting.openTabById('foenic-dashboard');
  }
}