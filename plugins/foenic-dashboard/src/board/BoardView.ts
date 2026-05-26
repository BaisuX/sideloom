import { ItemView, WorkspaceLeaf, Notice } from 'obsidian';
import type { BoardData } from '../types';
import { BOARD_VIEW_TYPE, ARCHIVE_VIEW_TYPE } from '../constants';
import { BoardDataManager } from './BoardData';
import { BoardRenderer } from './BoardRenderer';

export class BoardView extends ItemView {
  private boardData: BoardDataManager;
  private renderer: BoardRenderer | null = null;
  private data: BoardData | null = null;

  constructor(leaf: WorkspaceLeaf, boardData: BoardDataManager) {
    super(leaf);
    this.boardData = boardData;
  }

  getViewType(): string { return BOARD_VIEW_TYPE; }
  getDisplayText(): string { return '任务清单'; }
  getIcon(): string { return 'list-checks'; }

  async onOpen(): Promise<void> {
    this.containerEl.empty();
    this.containerEl.classList.add('foenic-dashboard');

    // 加载数据
    this.data = await this.boardData.loadBoard();

    // 创建渲染器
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
      () => this.openSettings()
    );

    this.renderer.render();

    // 注册全局键盘事件
    this.registerDomEvent(this.containerEl, 'keydown', (e) => {
      this.renderer?.handleKeyDown(e);
    });

    // 注册全局 mouseup 结束拖选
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
