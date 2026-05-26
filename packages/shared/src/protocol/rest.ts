/** REST API 路径常量（Base: /api） */
export const ApiPath = {
  HEALTH: '/health',
  DEVICES_PAIR: '/devices/pair',
  DEVICES: '/devices',
  DEVICE_BY_ID: '/devices/:id',
  KANBANS: '/kanbans',
  KANBAN_BY_ID: '/kanbans/:id',
  KANBAN_PUSH: '/kanbans/:id/push',
  PUSH: '/push',
  PUSH_RECORD_BY_ID: '/push-records/:id',
  SUBSCRIPTIONS: '/subscriptions',
  SUBSCRIPTION_BY_ID: '/subscriptions/:id',
} as const;

export type PairDeviceRequest = {
  pairingToken: string;
  deviceName: string;
  deviceType?: string;
  capabilities?: string[];
};

export type PairDeviceResponse = {
  deviceId: string;
  clientId: string;
  displayId: string;
  token: string;
  wsUrl: string;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    correlationId?: string;
  };
};
