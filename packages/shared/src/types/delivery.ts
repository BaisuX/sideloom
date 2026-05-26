export type DeliveryStatus = 'pending' | 'delivering' | 'delivered' | 'failed';

export type Delivery = {
  id: string;
  kanbanId: string;
  displayId: string;
  clientId?: string;
  kanbanVersion: number;
  contentSnapshot: string;
  status: DeliveryStatus;
  correlationId?: string;
  createdAt: string;
  deliveredAt?: string;
  failedAt?: string;
};
