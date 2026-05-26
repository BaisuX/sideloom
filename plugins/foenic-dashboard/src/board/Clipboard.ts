import type { ColumnId, SelectionRange, BoardRow } from '../types';
import { STATUS_ORDER } from '../constants';

export class Clipboard {
  /**
   * 将选区内容序列化为 TSV 字符串
   * @param getCellAt 获取指定单元格值的回调 (table, row, col) => string
   * @param selection 当前选区
   */
  static selectionToTSV(
    selection: SelectionRange,
    getCellAt: (table: ColumnId, row: number, col: number) => string
  ): string {
    const rows: string[] = [];
    for (let r = selection.r0; r <= selection.r1; r++) {
      const cells: string[] = [];
      for (let c = selection.c0; c <= selection.c1; c++) {
        cells.push(getCellAt(selection.table, r, c));
      }
      rows.push(cells.join('\t'));
    }
    return rows.join('\n');
  }

  /**
   * 复制选区到系统剪贴板
   */
  static async copySelection(
    selection: SelectionRange,
    getCellAt: (table: ColumnId, row: number, col: number) => string
  ): Promise<void> {
    const tsv = Clipboard.selectionToTSV(selection, getCellAt);
    await navigator.clipboard.writeText(tsv);
  }

  /**
   * 解析 TSV 文本并返回二维数组
   */
  static parseTSV(text: string): string[][] {
    return text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(line => line.split('\t'));
  }

  /**
   * 粘贴 TSV 到指定起始位置
   * @param tsv TSV 文本
   * @param startRow 起始行
   * @param startCol 起始列
   * @param table 当前列 ID
   * @param setCellAt 设置单元格值的回调 (table, row, col, value, isStatusCol) => boolean (true=成功)
   * @param ensureRows 确保行数足够的回调
   * @returns 粘贴的行数和列数，以及忽略的状态值列表
   */
  static pasteTSV(
    tsv: string,
    startRow: number,
    startCol: number,
    table: ColumnId,
    setCellAt: (table: ColumnId, row: number, col: number, value: string, isStatusCol: boolean) => boolean,
    ensureRows: (table: ColumnId, totalRows: number) => void
  ): { rows: number; cols: number; ignoredStatuses: string[] } {
    const grid = Clipboard.parseTSV(tsv);
    const maxCol = table === 'next' ? 2 : 1;
    const ignoredStatuses: string[] = [];
    const totalRowsNeeded = startRow + grid.length;

    ensureRows(table, totalRowsNeeded);

    for (let ri = 0; ri < grid.length; ri++) {
      const gridRow = grid[ri];
      if (!gridRow) continue;
      for (let ci = 0; ci < gridRow.length; ci++) {
        const targetRow = startRow + ri;
        const targetCol = startCol + ci;
        if (targetCol > maxCol) continue;

        const isStatusCol = table === 'next' && targetCol === 2;
        const value = gridRow[ci] ?? '';
        const success = setCellAt(table, targetRow, targetCol, value, isStatusCol);
        if (!success && isStatusCol) {
          ignoredStatuses.push(value);
        }
      }
    }

    return { rows: grid.length, cols: grid[0]?.length ?? 0, ignoredStatuses };
  }

  /**
   * 校验状态值是否合法
   */
  static isValidStatus(value: string): boolean {
    return STATUS_ORDER.includes(value);
  }
}
