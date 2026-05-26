export type KanbanType = 'schedule' | 'task' | 'note' | 'custom';

export type KanbanStatus = 'active' | 'paused' | 'archived';

export type Kanban = {
  id: string;
  name: string;
  type: KanbanType;
  content: string;
  config: Record<string, unknown>;
  status: KanbanStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
};
