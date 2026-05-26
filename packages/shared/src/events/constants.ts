/** 领域事件 type 常量（小写点分，禁止 plugin:/mobile: 前缀） */
export const DomainEvent = {
  CLIENT_REGISTERED: 'client.registered',
  CLIENT_AUTHENTICATED: 'client.authenticated',
  DEVICE_PAIRED: 'device.paired',
  DEVICE_CONNECTED: 'device.connected',
  DEVICE_DISCONNECTED: 'device.disconnected',
  DEVICE_REVOKED: 'device.revoked',
  CONTENT_SUBMITTED: 'content.submitted',
  KANBAN_CREATED: 'kanban.created',
  KANBAN_UPDATED: 'kanban.updated',
  KANBAN_DELETED: 'kanban.deleted',
  KANBAN_PUSH_REQUESTED: 'kanban.push.requested',
  KANBAN_PUSH_ACCEPTED: 'kanban.push.accepted',
  KANBAN_PUSH_REJECTED: 'kanban.push.rejected',
  DELIVERY_STARTED: 'delivery.started',
  DELIVERY_SUCCEEDED: 'delivery.succeeded',
  DELIVERY_FAILED: 'delivery.failed',
  SNAPSHOT_SAVED: 'snapshot.saved',
  SNAPSHOT_RESTORED: 'snapshot.restored',
  RESOURCE_CHANGED: 'resource.changed',
} as const;

export type DomainEventType = (typeof DomainEvent)[keyof typeof DomainEvent];
