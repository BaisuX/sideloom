import { ItemView, WorkspaceLeaf } from 'obsidian';
import type { ArchiveEntry, BoardRow, ColumnId } from '../types';
import { ARCHIVE_VIEW_TYPE, COLUMN_NAMES, COLUMN_WARNINGS, STATUS_ORDER } from '../constants';
import { STATUS_CLASS, statusLabel } from '../board/StatusColors';
import { BoardDataManager } from '../board/BoardData';

export class ArchiveView extends ItemView {
  private boardData: BoardDataManager;
  private archives: string[] = [];
  private activeId: string | null = null;
  private filterInput: HTMLInputElement | null = null;
  private listEl: HTMLUListElement | null = null;
  private previewEl: HTMLDivElement | null = null;

  constructor(leaf: WorkspaceLeaf, boardData: BoardDataManager) {
    super(leaf);
    this.boardData = boardData;
  }

  getViewType(): string { return ARCHIVE_VIEW_TYPE; }
  getDisplayText(): string { return '归档历史'; }
  getIcon(): string { return 'archive'; }

  async onOpen(): Promise<void> {
    this.containerEl.empty();
    this.containerEl.classList.add('foenic-dashboard');
    this.containerEl.tabIndex = -1;

    // 标题栏
    const header = this.containerEl.createEl('header', { cls: 'leaf-titlebar' });
    const headerLeft = header.createDiv();
    headerLeft.createEl('h1', { text: '归档历史' });
    headerLeft.createEl('span', { cls: 'meta', text: 'data/archives/ · 只读预览' });

    // 主体：左右布局
    const main = this.containerEl.createEl('main', { cls: 'leaf-body' });
    const shell = main.createDiv({ cls: 'archive-shell' });

    // 左侧边栏
    const sidebar = shell.createEl('aside', { cls: 'archive-sidebar' });
    sidebar.createEl('h2', { text: '归档日期' });
    this.filterInput = sidebar.createEl('input', {
      type: 'search',
      cls: 'archive-filter',
      placeholder: '筛选日期，如 2026-05',
    });
    this.filterInput.addEventListener('input', () => this.renderList());
    this.listEl = sidebar.createEl('ul', { cls: 'archive-list' });

    // 右侧预览
    const preview = shell.createEl('div', { cls: 'archive-preview' });
    const banner = preview.createEl('div', { cls: 'preview-banner' });
    banner.createEl('strong', { text: '只读预览' });
    banner.appendChild(document.createTextNode(' — 选择左侧日期查看快照。'));

    this.previewEl = preview.createDiv();

    const actions = preview.createDiv({ cls: 'archive-preview-actions' });
    const restoreBtn = actions.createEl('button', {
      cls: 'btn btn-secondary',
      text: '恢复到当前看板',
    });
    restoreBtn.disabled = true;
    restoreBtn.title = 'Phase 2';
    actions.createEl('span', { cls: 'meta', text: '恢复前将弹出确认对话框' });

    // 加载归档列表
    this.archives = await this.boardData.listArchives();
    this.renderList();
    if (this.archives.length > 0) {
      const first = this.archives[0];
      if (first) await this.selectArchive(first);
    }
  }

  async onClose(): Promise<void> {
    // 清理
  }

  private renderList(): void {
    if (!this.listEl || !this.filterInput) return;
    const filter = this.filterInput.value.trim().toLowerCase();
    this.listEl.empty();

    this.archives
      .filter(a => !filter || a.toLowerCase().includes(filter))
      .forEach(id => {
        const li = this.listEl!.createEl('li');
        const btn = li.createEl('button', { type: 'button' });
        if (id === this.activeId) btn.classList.add('active');
        btn.createEl('strong', { text: id.replace('.json', '') });
        btn.addEventListener('click', () => this.selectArchive(id));
      });
  }

  private async selectArchive(filename: string): Promise<void> {
    this.activeId = filename;
    try {
      const entry = await this.boardData.loadArchive(filename);
      this.renderPreview(entry);
    } catch {
      this.previewEl?.empty();
      this.previewEl?.createEl('p', { text: '加载归档失败', cls: 'meta' });
    }
    this.renderList();
  }

  private renderPreview(entry: ArchiveEntry): void {
    if (!this.previewEl) return;
    this.previewEl.empty();

    const grid = this.previewEl.createDiv({ cls: 'board-grid' });

    // 渲染四列（只读，pointer-events: none）
    const colIds: ColumnId[] = ['next', 'project', 'inbox', 'schedule'];
    for (const colId of colIds) {
      const col = grid.createEl('section', { cls: 'board-col' });
      col.dataset.col = colId;

      const head = col.createDiv({ cls: 'col-head' });
      head.createEl('h2', { text: COLUMN_NAMES[colId] });
      const warning = COLUMN_WARNINGS[colId] ?? '\u00a0';
      const warnCls = COLUMN_WARNINGS[colId] ? 'warn' : 'warn warn-placeholder';
      head.createEl('p', { cls: warnCls, text: warning });

      const wrap = col.createDiv({ cls: 'board-table-wrap' });
      const table = wrap.createEl('table', { cls: 'board-table' });

      const thead = table.createEl('thead');
      const headRow = thead.createEl('tr');
      headRow.createEl('th', { cls: 'col-item', text: '事项' });
      headRow.createEl('th', { cls: 'col-note', text: '备注' });
      if (colId === 'next') {
        headRow.createEl('th', { cls: 'col-status', text: '状态' });
      }

      const tbody = table.createEl('tbody');
      const rows = entry.columns[colId];
      if (rows.length === 0) {
        const tr = tbody.createEl('tr');
        tr.createEl('td', { text: '—' });
        tr.createEl('td');
      } else {
        for (const row of rows) {
          const tr = tbody.createEl('tr');
          tr.createEl('td', { text: row.item || '—' });
          tr.createEl('td', { text: row.note });
          if (colId === 'next') {
            const statusTd = tr.createEl('td');
            const pill = statusTd.createEl('span', {
              cls: 'status-pill ' + (STATUS_CLASS[row.status] || 'status-empty'),
              text: statusLabel(row.status),
            });
          }
        }
      }
    }
  }
}
