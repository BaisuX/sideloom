/** WebSocket 传输层事件名（MVP 冒号风格，见 doc/event-model.md 映射表） */
export const WsTransportEvent = {
  KANBAN_UPDATE: 'kanban:update',
  KANBAN_ACK: 'kanban:ack',
  DEVICE_ONLINE: 'device:online',
  DEVICE_OFFLINE: 'device:offline',
  SNAPSHOT_RESTORE: 'snapshot:restore',
} as const;

export type WsTransportEventName =
  (typeof WsTransportEvent)[keyof typeof WsTransportEvent];

export type WsMessageFrame<TPayload = Record<string, unknown>> = {
  event: WsTransportEventName | string;
  version: number;
  id: string;
  correlationId?: string;
  payload: TPayload;
};

export type KanbanUpdatePayload = {
  kanbanId: string;
  content: string;
  version: number;
  deliveryId: string;
  displayMode?: string;
};

export type KanbanAckPayload = {
  kanbanId: string;
  pushRecordId?: string;
  receivedAt: string;
};

export type SnapshotRestorePayload = {
  kanbanId: string;
  content: string;
  sequence: number;
  deliveryId?: string;
};

/**
 * 传输层事件 → 领域事件映射
 * kanban:ack 映射到 delivery.succeeded（不是 kanban.acknowledged）
 */
export const TRANSPORT_EVENT_MAP: Record<
  WsTransportEventName,
  readonly string[]
> = {
  'kanban:update': ['kanban.updated', 'delivery.started'],
  'kanban:ack': ['delivery.succeeded'],
  'device:online': ['device.connected'],
  'device:offline': ['device.disconnected'],
  'snapshot:restore': ['snapshot.restored'],
} as const;
