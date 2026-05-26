/** 领域事件 type 常量（小写点分，禁止 plugin:/mobile:/mcp: 前缀） */
export const DomainEvent = {
  // client.*
  CLIENT_REGISTERED: 'client.registered',
  CLIENT_CONNECTED: 'client.connected',
  CLIENT_DISCONNECTED: 'client.disconnected',
  CLIENT_AUTHENTICATED: 'client.authenticated',

  // device.*
  DEVICE_PAIR_REQUESTED: 'device.pair.requested',
  DEVICE_PAIRED: 'device.paired',
  DEVICE_CONNECTED: 'device.connected',
  DEVICE_DISCONNECTED: 'device.disconnected',
  DEVICE_REVOKED: 'device.revoked',
  DEVICE_AUTH_FAILED: 'device.auth.failed',

  // content.*
  CONTENT_SUBMITTED: 'content.submitted',
  CONTENT_NORMALIZED: 'content.normalized',

  // kanban.*
  KANBAN_CREATED: 'kanban.created',
  KANBAN_UPDATED: 'kanban.updated',
  KANBAN_DELETED: 'kanban.deleted',
  KANBAN_PUSH_REQUESTED: 'kanban.push.requested',
  KANBAN_PUSH_ACCEPTED: 'kanban.push.accepted',
  KANBAN_PUSH_REJECTED: 'kanban.push.rejected',

  // delivery.*
  DELIVERY_STARTED: 'delivery.started',
  DELIVERY_SUCCEEDED: 'delivery.succeeded',
  DELIVERY_FAILED: 'delivery.failed',
  DELIVERY_RETRY_SCHEDULED: 'delivery.retry.scheduled',

  // snapshot.*
  SNAPSHOT_SAVED: 'snapshot.saved',
  SNAPSHOT_RESTORED: 'snapshot.restored',

  // subscription.*
  SUBSCRIPTION_CREATED: 'subscription.created',
  SUBSCRIPTION_UPDATED: 'subscription.updated',
  SUBSCRIPTION_DELETED: 'subscription.deleted',

  // resource.*
  RESOURCE_CHANGED: 'resource.changed',

  // operation.*
  OPERATION_PROGRESSED: 'operation.progressed',
  OPERATION_CANCELLED: 'operation.cancelled',
} as const;

export type DomainEventType = (typeof DomainEvent)[keyof typeof DomainEvent];
