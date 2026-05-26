export type DeliveryStatus = 'pending' | 'delivered' | 'failed';

export type Delivery = {
  id: string;
  kanbanId: string;
  displayId: string;
  clientId: string;
  status: DeliveryStatus;
  kanbanVersion: number;
  contentSnapshot: string;
  correlationId?: string;
  createdAt: string;
  deliveredAt?: string;
  failedAt?: string;
  failureReason?: string;
};
