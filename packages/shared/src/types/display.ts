export type DisplayStatus = 'online' | 'offline';

export type Display = {
  id: string;
  clientId: string;
  name: string;
  status: DisplayStatus;
  capabilities: string[];
  currentKanbanId?: string;
  lastSeenAt: string;
  lastAckAt?: string;
};
