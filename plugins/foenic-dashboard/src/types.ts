/** 一行数据 */
export interface BoardRow {
  id: string;
  item: string;
  note: string;
  status: string; // 仅 next 列使用，其余列为空字符串
}

/** 四列看板数据 */
export interface BoardData {
  version: number;
  updatedAt: string; // ISO 8601
  boardDate: string; // YYYY-MM-DD
  columns: {
    next: BoardRow[];
    project: BoardRow[];
    inbox: BoardRow[];
    schedule: BoardRow[];
  };
  settings: AutoArchiveSettings;
}

/** 自动归档设置 */
export interface AutoArchiveSettings {
  enabled: boolean;
  time: string; // HH:mm
}

/** 归档条目 */
export interface ArchiveEntry extends BoardData {
  archivedAt: string;
  sourceBoardDate: string;
}

/** 看板列 ID */
export type ColumnId = 'next' | 'project' | 'inbox' | 'schedule';

/** 选区范围 */
export interface SelectionRange {
  table: ColumnId;
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

/** 单元格坐标 */
export interface CellCoord {
  table: ColumnId;
  row: number;
  col: number;
}
