/** 状态值到 CSS class 的映射 */
export const STATUS_CLASS: Record<string, string> = {
  '': 'status-empty',
  '执行中': 'status-active',
  '已暂停': 'status-paused',
  '已完成': 'status-done',
  'Fork': 'status-fork',
  '废弃': 'status-discard',
};

/** 状态 pill 显示文字 */
export function statusLabel(status: string): string {
  return status || '空';
}
