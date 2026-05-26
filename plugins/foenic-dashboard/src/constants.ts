import type { ColumnId } from './types';

export const PLUGIN_ID = 'foenic-dashboard';
export const BOARD_VIEW_TYPE = 'foenic-dashboard';
export const ARCHIVE_VIEW_TYPE = 'foenic-dashboard-archive';

export const COLUMN_IDS: ColumnId[] = ['next', 'project', 'inbox', 'schedule'];

export const COLUMN_NAMES: Record<ColumnId, string> = {
  next: '下一步行动清单',
  project: '项目计划清单',
  inbox: '待处理清单',
  schedule: '日程表清单',
};

export const COLUMN_WARNINGS: Partial<Record<ColumnId, string>> = {
  inbox: '【尽量少用】',
  schedule: '【使用日程工具代替】',
};

export const STATUS_ORDER = ['', '执行中', '已暂停', '已完成', 'Fork', '废弃'];

export const DATA_DIR = 'data';
export const BOARD_FILE = 'data/board.json';
export const ARCHIVES_DIR = 'data/archives';

export const BOARD_VERSION = 1;
export const SAVE_DEBOUNCE_MS = 300;
