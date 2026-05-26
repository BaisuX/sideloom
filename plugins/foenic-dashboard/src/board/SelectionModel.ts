import type { ColumnId, SelectionRange, CellCoord } from '../types';

export class SelectionModel {
  private selection: SelectionRange | null = null;
  private anchor: CellCoord | null = null;

  /** 获取当前选区 */
  getSelection(): SelectionRange | null { return this.selection; }

  /** 获取锚点 */
  getAnchor(): CellCoord | null { return this.anchor; }

  /** 设置选区（mousedown） */
  startSelection(coord: CellCoord): void {
    this.anchor = coord;
    this.selection = { table: coord.table, r0: coord.row, r1: coord.row, c0: coord.col, c1: coord.col };
  }

  /** 扩展选区（mousemove drag 或 shift+click） */
  extendTo(coord: CellCoord): void {
    if (!this.anchor) { this.startSelection(coord); return; }
    if (coord.table !== this.anchor.table) return;
    this.selection = {
      table: coord.table,
      r0: Math.min(this.anchor.row, coord.row),
      r1: Math.max(this.anchor.row, coord.row),
      c0: Math.min(this.anchor.col, coord.col),
      c1: Math.max(this.anchor.col, coord.col),
    };
  }

  /** Shift+方向键扩展选区（以 anchor 为固定角，活动角为 r1/c1） */
  shiftExtend(dRow: number, dCol: number, maxRow: number): void {
    if (!this.selection) return;
    if (!this.anchor) {
      this.anchor = { table: this.selection.table, row: this.selection.r0, col: this.selection.c0 };
    }
    const maxCol = this.maxColFor(this.selection.table);
    const focusRow = Math.max(0, Math.min(maxRow, this.selection.r1 + dRow));
    const focusCol = Math.max(0, Math.min(maxCol, this.selection.c1 + dCol));
    this.extendTo({ table: this.selection.table, row: focusRow, col: focusCol });
  }

  /** 移动选区（非扩展，方向键） */
  move(dRow: number, dCol: number, maxRow: number): CellCoord | null {
    if (!this.selection) return null;
    const row = this.selection.r0 + dRow;
    const col = this.selection.c0 + dCol;
    const maxCol = this.maxColFor(this.selection.table);
    const clampedCol = Math.max(0, Math.min(maxCol, col));
    const clampedRow = Math.max(0, Math.min(maxRow, row));
    const coord: CellCoord = { table: this.selection.table, row: clampedRow, col: clampedCol };
    this.anchor = coord;
    this.selection = { table: coord.table, r0: clampedRow, r1: clampedRow, c0: clampedCol, c1: clampedCol };
    return coord;
  }

  /** 清除选区 */
  clearSelection(): void {
    this.selection = null;
    this.anchor = null;
  }

  /** 判断坐标是否在选区内 */
  isInSelection(coord: CellCoord): boolean {
    if (!this.selection || coord.table !== this.selection.table) return false;
    return coord.row >= this.selection.r0 && coord.row <= this.selection.r1
      && coord.col >= this.selection.c0 && coord.col <= this.selection.c1;
  }

  private maxColFor(table: ColumnId): number {
    return table === 'next' ? 2 : 1;
  }
}
