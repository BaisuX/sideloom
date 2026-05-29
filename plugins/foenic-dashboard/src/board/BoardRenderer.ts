import type { BoardData, BoardRow, ColumnId, SelectionRange, CellCoord, LastGatewayPush } from '../types';
import { COLUMN_IDS, COLUMN_NAMES, COLUMN_WARNINGS, STATUS_ORDER, SAVE_DEBOUNCE_MS } from '../constants';
import { STATUS_CLASS, statusLabel } from './StatusColors';
import { SelectionModel } from './SelectionModel';
import { Clipboard } from './Clipboard';
import { StatusMenu } from './StatusMenu';

export class BoardRenderer {
  private containerEl: HTMLElement;
  private data: BoardData;
  private selectionModel: SelectionModel;
  private statusMenu: StatusMenu;
  private editingCell: HTMLDivElement | null = null;
  private saveTimer: number | null = null;
  private isDragging = false;
  private onSave: (data: BoardData) => void;
  private onArchive: () => void;
  private onOpenArchive: () => void;
  private onOpenSettings: () => void;
  private gatewayEnabled = false;
  private lastGatewayPush: LastGatewayPush | undefined;
  private collapsedCols: Set<ColumnId> = new Set();

  constructor(
    containerEl: HTMLElement,
    data: BoardData,
    onSave: (data: BoardData) => void,
    onArchive: () => void,
    onOpenArchive: () => void,
    onOpenSettings: () => void
  ) {
    this.containerEl = containerEl;
    this.data = data;
    this.onSave = onSave;
    this.onArchive = onArchive;
    this.onOpenArchive = onOpenArchive;
    this.onOpenSettings = onOpenSettings;
    this.selectionModel = new SelectionModel();
    this.statusMenu = new StatusMenu();
  }

  /** 完整渲染看板 */
  render(): void {
    this.containerEl.empty();
    this.containerEl.tabIndex = -1;

    // 顶部栏
    this.renderHeader();

    // 主体区域
    const main = this.containerEl.createEl('main', { cls: 'leaf-body' });

    // 提示栏
    this.renderHintBar(main);

    const scroll = main.createDiv({ cls: 'board-scroll' });
    const grid = scroll.createDiv({ cls: 'board-grid' });
    // 动态设置网格列：折叠列占最小宽度，展开列平分剩余空间
    const colTemplates = COLUMN_IDS.map(id =>
      this.collapsedCols.has(id) ? 'minmax(60px, 100px)' : '1fr'
    );
    grid.style.gridTemplateColumns = colTemplates.join(' ');
    for (const colId of COLUMN_IDS) {
      this.renderColumn(grid, colId);
    }
  }

  /** 结束拖选（document mouseup） */
  endDrag(): void {
    this.isDragging = false;
  }

  /** 更新数据（外部加载后调用） */
  updateData(data: BoardData): void {
    this.data = data;
    this.render();
  }

  /** 设置 Gateway 状态 */
  setGatewayStatus(enabled: boolean, last?: LastGatewayPush): void {
    this.gatewayEnabled = enabled;
    this.lastGatewayPush = last;
  }

  /** 销毁 */
  destroy(): void {
    this.statusMenu.destroy();
    if (this.saveTimer) clearTimeout(this.saveTimer);
  }

  // ---- 私有方法 ----

  private renderHeader(): void {
    // 自动更新看板日期为当天
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.boardDate !== today) {
      this.data.boardDate = today;
      this.scheduleSave();
    }

    const header = this.containerEl.createEl('header', { cls: 'leaf-titlebar' });
    const left = header.createDiv();
    left.createEl('h1', { text: '任务清单' });

    const toolbar = header.createDiv({ cls: 'toolbar' });

    // 看板日期
    const dateDisplay = toolbar.createDiv({ cls: 'board-date-display' });
    dateDisplay.createEl('span', { cls: 'meta', text: '看板日期' });
    const timeEl = dateDisplay.createEl('time', { text: this.data.boardDate });
    timeEl.setAttribute('datetime', this.data.boardDate);

    // 归档按钮
    const archiveBtn = toolbar.createEl('button', {
      cls: 'btn btn-secondary',
      text: '归档当前看板',
    });
    archiveBtn.addEventListener('click', () => this.onArchive());

    // 设置入口
    const settingsBtn = toolbar.createEl('button', {
      cls: 'btn btn-ghost',
      text: '设置',
    });
    settingsBtn.addEventListener('click', () => this.onOpenSettings());

    // 归档历史入口
    const historyBtn = toolbar.createEl('button', {
      cls: 'btn btn-ghost',
      text: '历史',
    });
    historyBtn.addEventListener('click', () => this.onOpenArchive());

    // Gateway 状态指示
    if (this.gatewayEnabled) {
      const gwStatus = toolbar.createDiv({ cls: 'gateway-status-indicator' });
      if (this.lastGatewayPush) {
        gwStatus.createSpan({ cls: 'gateway-dot gateway-synced', text: '●' });
      } else {
        gwStatus.createSpan({ cls: 'gateway-dot gateway-ready', text: '○' });
      }
    }
  }

  private renderHintBar(parent: HTMLElement): void {
    const bar = parent.createDiv({ cls: 'hint-bar' });
    bar.createSpan({ text: '双击编辑事项/备注' });
    bar.createSpan({ text: '拖选 / Shift+方向键 扩选' });

    const del = bar.createSpan();
    del.createEl('kbd', { text: 'Delete' });
    del.appendText(' 清空选区 · ');
    del.createEl('kbd', { text: '⌘⌫' });
    del.appendText(' 删行');

    const cpc = bar.createSpan();
    cpc.createEl('kbd', { text: '⌘C' });
    cpc.appendText(' / ');
    cpc.createEl('kbd', { text: '⌘V' });
    cpc.appendText(' TSV ↔ Excel');

    bar.createSpan({ text: '状态列单击下拉' });

    const esc = bar.createSpan();
    esc.createEl('kbd', { text: 'Esc' });
    esc.appendText(' 取消编辑');
  }

  private renderColumn(grid: HTMLElement, colId: ColumnId): void {
    const isCollapsible = colId === 'inbox' || colId === 'schedule';
    const isCollapsed = this.collapsedCols.has(colId);

    const col = grid.createEl('section', { cls: `board-col${isCollapsed ? ' collapsed' : ''}` });
    col.dataset.col = colId;

    // 列头
    const head = col.createDiv({ cls: 'col-head' });
    const headTitle = head.createDiv({ cls: 'col-head-title' });
    headTitle.createEl('h2', { text: COLUMN_NAMES[colId] });
    if (isCollapsible) {
      const collapseBtn = headTitle.createEl('button', {
        cls: 'btn btn-ghost btn-collapse',
        text: isCollapsed ? '▸' : '▾',
      });
      collapseBtn.title = isCollapsed ? '展开' : '收起';
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.collapsedCols.has(colId)) {
          this.collapsedCols.delete(colId);
        } else {
          this.collapsedCols.add(colId);
        }
        this.render();
        this.containerEl.focus();
      });
    }
    const warnText = COLUMN_WARNINGS[colId] ?? ' ';
    const warnCls = COLUMN_WARNINGS[colId] ? 'warn' : 'warn warn-placeholder';
    head.createEl('p', { cls: warnCls, text: warnText });

    // 收起状态不渲染表格内容
    if (isCollapsed) return;

    // 表格
    const wrap = col.createDiv({ cls: 'board-table-wrap' });
    const table = wrap.createEl('table', { cls: 'board-table' });
    table.dataset.tableId = colId;

    // thead
    const thead = table.createEl('thead');
    const headRow = thead.createEl('tr');
    headRow.createEl('th', { cls: 'col-item', text: '事项' });
    headRow.createEl('th', { cls: 'col-note', text: '备注' });
    if (colId === 'next') {
      headRow.createEl('th', { cls: 'col-status', text: '状态' });
    }

    // tbody
    const tbody = table.createEl('tbody');
    const rows = this.data.columns[colId];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row) this.renderRow(tbody, colId, row, i);
    }

    // 添加行按钮
    const actions = col.createDiv({ cls: 'col-actions' });
    const addBtn = actions.createEl('button', {
      cls: 'btn btn-ghost',
      text: '+ 添加行',
    });
    addBtn.addEventListener('click', () => {
      this.endEdit();
      this.addRows(colId, 1);
    });

    const addManyBtn = actions.createEl('button', {
      cls: 'btn btn-ghost btn-add-multi',
      text: '+5',
    });
    addManyBtn.type = 'button';
    addManyBtn.title = '一次添加 5 行';
    addManyBtn.addEventListener('click', () => {
      this.endEdit();
      this.addRows(colId, 5);
    });
  }

  private addRows(colId: ColumnId, count: number): void {
    const startIdx = this.data.columns[colId].length;
    for (let i = 0; i < count; i++) {
      const row = { id: crypto.randomUUID(), item: '', note: '', status: '' };
      this.data.columns[colId].push(row);
      this.appendRowElement(colId, row, startIdx + i);
    }
    this.scheduleSave();
    this.containerEl.focus();
  }

  private renderRow(tbody: HTMLElement, colId: ColumnId, row: BoardRow, index: number): void {
    const tr = tbody.createEl('tr');

    // 事项格
    this.createCell(tr, colId, index, 0, row.item);
    // 备注格
    this.createCell(tr, colId, index, 1, row.note);

    // 状态格（仅 next 列）- 支持拖选
    if (colId === 'next') {
      this.createStatusCell(tr, colId, index, row.status);
    }
  }

  private createStatusCell(tr: HTMLElement, colId: ColumnId, row: number, status: string): void {
    const td = tr.createEl('td');
    const cell = td.createDiv({
      cls: `cell status-cell ${STATUS_CLASS[status] || 'status-empty'}`,
    });
    cell.dataset.table = colId;
    cell.dataset.row = String(row);
    cell.dataset.col = '2';
    cell.dataset.status = status;
    cell.tabIndex = -1;
    const pill = cell.createEl('span', { cls: 'status-pill', text: statusLabel(status) });

    // mousedown → 选区（支持拖选）
    let startX = 0, startY = 0;
    cell.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      startX = e.clientX;
      startY = e.clientY;
      this.containerEl.focus();
      this.statusMenu.close();
      this.endEdit();
      const coord: CellCoord = { table: colId, row, col: 2 };
      if (e.shiftKey && this.selectionModel.getSelection()) {
        this.selectionModel.extendTo(coord);
      } else {
        this.selectionModel.startSelection(coord);
        this.isDragging = true;
      }
      this.applySelectionUI();
    });

    // mouseover → 拖选
    cell.addEventListener('mouseover', () => {
      if (!this.isDragging) return;
      this.selectionModel.extendTo({ table: colId, row, col: 2 });
      this.applySelectionUI();
    });

    // 单击打开状态菜单（拖选后不弹出）
    cell.addEventListener('click', (e) => {
      if (Math.abs(e.clientX - startX) > 5 || Math.abs(e.clientY - startY) > 5) return;
      e.stopPropagation();
      this.statusMenu.open(cell, (newStatus: string) => {
        cell.dataset.status = newStatus;
        cell.className = `cell status-cell selected ${STATUS_CLASS[newStatus] || 'status-empty'}`;
        pill.textContent = statusLabel(newStatus);
        const boardRow = this.data.columns[colId][row];
        if (boardRow) boardRow.status = newStatus;
        this.scheduleSave();
      });
    });
  }

  private createCell(tr: HTMLElement, colId: ColumnId, row: number, col: number, value: string): HTMLDivElement {
    const td = tr.createEl('td');
    const cell = td.createDiv({ cls: 'cell' });
    cell.dataset.table = colId;
    cell.dataset.row = String(row);
    cell.dataset.col = String(col);
    cell.tabIndex = -1;
    const textSpan = cell.createEl('span', { cls: 'item-text', text: value });

    // mousedown → 选区
    cell.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.containerEl.focus();
      this.statusMenu.close();
      this.endEdit();
      const coord: CellCoord = { table: colId, row, col };
      if (e.shiftKey && this.selectionModel.getSelection()) {
        this.selectionModel.extendTo(coord);
      } else {
        this.selectionModel.startSelection(coord);
        this.isDragging = true;
      }
      this.applySelectionUI();
    });

    // mouseover → 拖选
    cell.addEventListener('mouseover', () => {
      if (!this.isDragging) return;
      this.selectionModel.extendTo({ table: colId, row, col });
      this.applySelectionUI();
    });

    // 双击编辑
    cell.addEventListener('dblclick', (e) => {
      if (cell.classList.contains('status-cell')) return;
      if (this.editingCell !== cell) {
        this.startEdit(cell, textSpan, colId, row, col);
      }
    });

    return cell;
  }

  private startEdit(cell: HTMLDivElement, textSpan: HTMLElement, colId: ColumnId, row: number, col: number): void {
    this.endEdit();
    this.editingCell = cell;
    cell.classList.add('editing');
    cell.dataset.prev = textSpan.textContent || '';
    textSpan.setAttribute('contenteditable', 'true');
    textSpan.focus();

    // 选中全部文字
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.selectNodeContents(textSpan);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  private endEdit(revert = false, opts?: { appendRow?: boolean }): void {
    if (!this.editingCell) return;
    const cell = this.editingCell;
    const textSpan = cell.querySelector('.item-text') as HTMLElement | null;
    const colId = cell.dataset.table as ColumnId;
    const rowIdx = parseInt(cell.dataset.row || '0', 10);
    const colIdx = parseInt(cell.dataset.col || '0', 10);

    if (textSpan) {
      textSpan.removeAttribute('contenteditable');
      if (revert && cell.dataset.prev !== undefined) {
        textSpan.textContent = cell.dataset.prev;
      } else {
        const boardRow = this.data.columns[colId][rowIdx];
        if (boardRow) {
          const field = colIdx === 0 ? 'item' : 'note';
          boardRow[field] = textSpan.textContent || '';
        }
        this.scheduleSave();
      }
    }
    cell.classList.remove('editing');
    delete cell.dataset.prev;
    this.editingCell = null;

    // 编辑结束后恢复容器焦点，确保方向键可用
    this.containerEl.focus();

    if (!revert && opts?.appendRow && colIdx === 0) {
      this.maybeAppendRowAfterEdit(colId, rowIdx, colIdx);
    }
  }

  private applySelectionUI(): void {
    // 清除所有 selected
    this.containerEl.querySelectorAll('.cell.selected').forEach(c => c.classList.remove('selected'));
    const sel = this.selectionModel.getSelection();
    if (!sel) return;
    for (let r = sel.r0; r <= sel.r1; r++) {
      for (let c = sel.c0; c <= sel.c1; c++) {
        const cell = this.findCell(sel.table, r, c);
        if (cell) cell.classList.add('selected');
      }
    }
  }

  private findCell(table: ColumnId, row: number, col: number): HTMLDivElement | null {
    return this.containerEl.querySelector(
      `.cell[data-table="${table}"][data-row="${row}"][data-col="${col}"]`
    ) as HTMLDivElement | null;
  }

  private getCellValue(table: ColumnId, row: number, col: number): string {
    const cell = this.findCell(table, row, col);
    if (!cell) return '';
    if (cell.classList.contains('status-cell')) {
      return cell.dataset.status || '';
    }
    const textSpan = cell.querySelector('.item-text');
    return textSpan?.textContent || '';
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.onSave(this.data);
    }, SAVE_DEBOUNCE_MS);
  }

  private getMaxRow(table: ColumnId): number {
    return Math.max(0, this.data.columns[table].length - 1);
  }

  /** 在最后一行编辑完成后自动追加空行 */
  private maybeAppendRowAfterEdit(colId: ColumnId, rowIdx: number, focusCol: number): void {
    const rows = this.data.columns[colId];
    if (rowIdx !== rows.length - 1) return;
    const row = rows[rowIdx];
    if (!row || (!row.item.trim() && !row.note.trim())) return;
    rows.push({ id: crypto.randomUUID(), item: '', note: '', status: '' });
    this.scheduleSave();
    const newRow = rows[rows.length - 1];
    if (newRow) this.appendRowElement(colId, newRow, rows.length - 1);
    this.selectionModel.startSelection({ table: colId, row: rowIdx + 1, col: focusCol });
    this.applySelectionUI();
    this.containerEl.focus();
  }

  /** 清空选区内单元格 */
  private clearSelectedCells(): void {
    const sel = this.selectionModel.getSelection();
    if (!sel) return;
    for (let r = sel.r0; r <= sel.r1; r++) {
      for (let c = sel.c0; c <= sel.c1; c++) {
        const dataRow = this.data.columns[sel.table][r];
        if (!dataRow) continue;
        if (c === 2 && sel.table === 'next') {
          dataRow.status = '';
        } else if (c === 0) {
          dataRow.item = '';
        } else if (c === 1) {
          dataRow.note = '';
        } else {
          continue;
        }
        this.refreshCellValue(sel.table, r, c, '');
      }
    }
    this.scheduleSave();
    this.applySelectionUI();
  }

  /** 删除选区覆盖的所有行（至少保留一行） */
  private deleteSelectedRows(): void {
    const sel = this.selectionModel.getSelection();
    if (!sel) return;
    const col = this.data.columns[sel.table];
    const from = sel.r0;
    const to = sel.r1;
    const removeCount = to - from + 1;

    // 移除 DOM 行
    const table = this.containerEl.querySelector(`table[data-table-id="${sel.table}"]`) as HTMLTableElement;
    if (table) {
      const rows = table.querySelectorAll('tbody tr');
      for (let i = to; i >= from; i--) {
        const row = rows[i];
        if (row) row.remove();
      }
    }

    if (removeCount >= col.length) {
      col.splice(0, col.length, { id: crypto.randomUUID(), item: '', note: '', status: '' });
      const firstRow = col[0];
      if (firstRow) this.appendRowElement(sel.table, firstRow, 0);
    } else {
      col.splice(from, removeCount);
    }

    // 更新受影响行的 data-row 属性
    if (table) {
      const remainingRows = table.querySelectorAll('tbody tr');
      remainingRows.forEach((tr, idx) => {
        const cells = tr.querySelectorAll('.cell');
        cells.forEach(cell => {
          (cell as HTMLElement).dataset.row = String(idx);
        });
      });
    }

    this.selectionModel.clearSelection();
    this.scheduleSave();
    this.showToast(`已删除 ${removeCount} 行`);
  }

  /** 确保列有足够行数 */
  private ensureRows(table: ColumnId, totalRows: number): void {
    const col = this.data.columns[table];
    while (col.length < totalRows) {
      const row = { id: crypto.randomUUID(), item: '', note: '', status: '' };
      col.push(row);
      this.appendRowElement(table, row, col.length - 1);
    }
  }

  /** 追加单个 DOM 行到指定列表格 tbody */
  private appendRowElement(colId: ColumnId, row: BoardRow, index: number): void {
    const table = this.containerEl.querySelector(`table[data-table-id="${colId}"]`) as HTMLTableElement;
    if (!table) return;
    const tbody = table.querySelector('tbody');
    if (!tbody) return;
    const tr = tbody.createEl('tr');
    this.createCell(tr, colId, index, 0, row.item);
    this.createCell(tr, colId, index, 1, row.note);
    if (colId === 'next') {
      this.createStatusCell(tr, colId, index, row.status);
    }
  }

  /** 更新单个 cell 的文本内容 */
  private refreshCellValue(table: ColumnId, row: number, col: number, value: string): void {
    const cell = this.findCell(table, row, col);
    if (!cell) return;
    if (cell.classList.contains('status-cell')) {
      cell.dataset.status = value;
      cell.className = `cell status-cell selected ${STATUS_CLASS[value] || 'status-empty'}`;
      const pill = cell.querySelector('.status-pill');
      if (pill) pill.textContent = statusLabel(value);
    } else {
      const textSpan = cell.querySelector('.item-text');
      if (textSpan) textSpan.textContent = value;
    }
  }

  /** 在选区位置进入编辑模式 */
  private enterEditAtSelection(): void {
    const sel = this.selectionModel.getSelection();
    if (!sel) return;
    const cell = this.findCell(sel.table, sel.r0, sel.c0);
    if (!cell || cell.classList.contains('status-cell')) return;
    const textSpan = cell.querySelector('.item-text') as HTMLElement;
    if (textSpan) this.startEdit(cell, textSpan, sel.table, sel.r0, sel.c0);
  }

  /** 全局键盘事件 */
  handleKeyDown(e: KeyboardEvent): void {
    // Esc
    if (e.key === 'Escape') {
      if (this.editingCell) {
        this.endEdit(true);
        e.preventDefault();
        return;
      }
      this.selectionModel.clearSelection();
      this.applySelectionUI();
      this.statusMenu.close();
      return;
    }

    // ⌘C / Ctrl+C
    if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
      const sel = this.selectionModel.getSelection();
      if (sel) {
        e.preventDefault();
        Clipboard.copySelection(sel, (table, row, col) => this.getCellValue(table, row, col));
      }
      return;
    }

    // ⌘V / Ctrl+V
    if ((e.metaKey || e.ctrlKey) && e.key === 'v') {
      const sel = this.selectionModel.getSelection();
      if (sel) {
        e.preventDefault();
        navigator.clipboard.readText().then(text => {
          const result = Clipboard.pasteTSV(
            text,
            sel.r0,
            sel.c0,
            sel.table,
            (table, row, col, value, isStatusCol) => {
              if (isStatusCol) {
                if (!Clipboard.isValidStatus(value)) return false;
                const cell = this.findCell(table, row, col);
                if (cell) {
                  cell.dataset.status = value;
                  cell.className = `cell status-cell ${STATUS_CLASS[value] || 'status-empty'}`;
                  const pill = cell.querySelector('.status-pill');
                  if (pill) pill.textContent = statusLabel(value);
                }
                const dataRow = this.data.columns[table][row];
                if (dataRow) dataRow.status = value;
              } else {
                const cell = this.findCell(table, row, col);
                if (cell) {
                  const textSpan = cell.querySelector('.item-text');
                  if (textSpan) textSpan.textContent = value;
                }
                const dataRow = this.data.columns[table][row];
                if (dataRow) {
                  const field = col === 0 ? 'item' : 'note';
                  dataRow[field] = value;
                }
              }
              return true;
            },
            (table, totalRows) => this.ensureRows(table, totalRows)
          );
          this.scheduleSave();
          // Toast 提示忽略的状态值
          if (result.ignoredStatuses.length > 0) {
            this.showToast(`无效状态已忽略：${result.ignoredStatuses.join(', ')}`);
          }
        });
      }
      return;
    }

    // 编辑态键盘
    if (this.editingCell) {
      const col = parseInt(this.editingCell.dataset.col || '0');
      const isNoteCol = col === 1;

      // Enter
      if (e.key === 'Enter') {
        const colId = this.editingCell.dataset.table as ColumnId;
        const rowIdx = parseInt(this.editingCell.dataset.row || '0', 10);
        const isLastRow = rowIdx === this.getMaxRow(colId);

        if (e.shiftKey) {
          // Shift+Enter: 结束编辑 + 下移一行 + 自动编辑
          e.preventDefault();
          this.endEdit(false, { appendRow: false });
          const nextRow = Math.min(rowIdx + 1, this.getMaxRow(colId));
          this.selectionModel.startSelection({ table: colId, row: nextRow, col });
          this.applySelectionUI();
          this.enterEditAtSelection();
          return;
        }

        // 事项列 Enter 或 备注列 Cmd/Ctrl+Enter: 结束编辑 + 下移
        if (col === 0 || e.metaKey || e.ctrlKey) {
          e.preventDefault();
          this.endEdit(false, { appendRow: col === 0 && isLastRow });
          const nextRow = Math.min(rowIdx + 1, this.getMaxRow(colId));
          this.selectionModel.startSelection({ table: colId, row: nextRow, col });
          this.applySelectionUI();
          this.enterEditAtSelection();
          return;
        }
        // 备注列普通 Enter: 换行（contenteditable 默认）
        return;
      }

      // Tab
      if (e.key === 'Tab') {
        e.preventDefault();
        const colId = this.editingCell.dataset.table as ColumnId;
        const rowIdx = parseInt(this.editingCell.dataset.row || '0', 10);
        const isLastRow = rowIdx === this.getMaxRow(colId);
        const isItemCol = col === 0;
        this.endEdit(false, { appendRow: isItemCol && isLastRow && !e.shiftKey });
        const table = (this.selectionModel.getSelection()?.table ?? colId) as ColumnId;
        const coord = this.selectionModel.move(0, e.shiftKey ? -1 : 1, this.getMaxRow(table));
        if (coord) this.applySelectionUI();
        return;
      }
      return;
    }

    // 非编辑态：可打印字符自动进入编辑
    if (!this.editingCell && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const sel = this.selectionModel.getSelection();
      if (sel) {
        const cell = this.findCell(sel.table, sel.r0, sel.c0);
        if (cell && !cell.classList.contains('status-cell')) {
          const textSpan = cell.querySelector('.item-text') as HTMLElement;
          if (textSpan) {
            this.startEdit(cell, textSpan, sel.table, sel.r0, sel.c0);
            return;
          }
        }
      }
    }

    // Delete / Backspace：清空选区
    if (e.key === 'Delete' || e.code === 'Backspace') {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'Delete' || e.code === 'Backspace')) {
        e.preventDefault();
        this.deleteSelectedRows();
        return;
      }
      if (!e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        this.clearSelectedCells();
        return;
      }
    }

    // 非编辑态方向键
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      if (!this.selectionModel.getSelection()) {
        this.selectionModel.startSelection({ table: 'next', row: 0, col: 0 });
      }
      const table = this.selectionModel.getSelection()!.table;
      const maxRow = this.getMaxRow(table);
      const dRow = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      const dCol = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;

      if (e.shiftKey) {
        this.selectionModel.shiftExtend(dRow, dCol, maxRow);
      } else {
        this.selectionModel.move(dRow, dCol, maxRow);
      }
      this.applySelectionUI();
      this.scrollCellIntoView(this.selectionModel.getSelection());
      return;
    }

    // Tab 非编辑态
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!this.selectionModel.getSelection()) {
        this.selectionModel.startSelection({ table: 'next', row: 0, col: 0 });
      }
      const table = this.selectionModel.getSelection()!.table;
      const coord = this.selectionModel.move(0, e.shiftKey ? -1 : 1, this.getMaxRow(table));
      if (coord) {
        this.applySelectionUI();
        this.scrollCellIntoView(this.selectionModel.getSelection());
      }
    }
  }

  private scrollCellIntoView(sel: SelectionRange | null): void {
    if (!sel) return;
    const cell = this.findCell(sel.table, sel.r1, sel.c1);
    if (!cell) return;
    const wrap = cell.closest('.board-table-wrap') as HTMLElement | null;
    const tr = cell.closest('tr') as HTMLElement | null;
    if (wrap && tr) {
      const top = tr.offsetTop - wrap.clientHeight / 2;
      wrap.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    }
  }

  private showToast(msg: string): void {
    let toast = this.containerEl.querySelector('.toast') as HTMLDivElement | null;
    if (!toast) {
      toast = this.containerEl.createDiv({ cls: 'toast' });
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
    }
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast?.classList.remove('show'), 2600);
  }
}
