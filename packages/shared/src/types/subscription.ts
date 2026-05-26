export type SubscriptionMode = 'pinned' | 'rotation' | 'on_demand';

export type DisplaySubscription = {
  id: string;
  displayId: string;
  kanbanId: string;
  mode: SubscriptionMode;
  priority: number;
  enabled: boolean;
  lastDeliveredVersion?: number;
  createdAt: string;
  updatedAt: string;
};
