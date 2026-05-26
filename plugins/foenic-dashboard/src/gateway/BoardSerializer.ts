import type { BoardData } from '../types';
import { COLUMN_IDS, COLUMN_NAMES } from '../constants';

/** 将 BoardData 序列化为 Markdown 格式，用于 Gateway 推送 */
export function serializeBoardToMarkdown(
  data: BoardData
): { markdown: string; correlationId: string } {
  const correlationId = `foenic-dashboard:${data.boardDate}:${Date.now()}`;

  const lines: string[] = [];

  // H1
  lines.push(`# Foenic Dashboard - ${data.boardDate}`);

  for (const columnId of COLUMN_IDS) {
    const columnName = COLUMN_NAMES[columnId];
    const rows = data.columns[columnId];

    lines.push('');
    lines.push(`## ${columnName}`);

    for (const row of rows) {
      // 跳过完全空的行
      if (!row.item && !row.note) {
        continue;
      }

      // 渲染条目行
      if (columnId === 'next') {
        lines.push(`- [${row.status}] ${row.item}`);
      } else {
        lines.push(`- ${row.item}`);
      }

      // 渲染备注
      if (row.note) {
        lines.push(`  备注：${row.note}`);
      }
    }
  }

  const markdown = lines.join('\n');

  return { markdown, correlationId };
}