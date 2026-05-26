const BASE = '/api';
const TOKEN_KEY = 'sideloom.web.bearerToken';

export function getBearerToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? '';
}

export function setBearerToken(token: string): void {
  const trimmed = token.trim();
  if (trimmed) {
    localStorage.setItem(TOKEN_KEY, trimmed);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getBearerToken();
  const headers: HeadersInit = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...init?.headers,
  };
  if (init?.body !== undefined) {
    (headers as Record<string, string>)['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Devices
  listDevices: () => request<{ devices: Array<{ deviceId: string; clientId: string; name: string; status: string; lastSeenAt: string }> }>('/devices'),
  pairDevice: (body: { pairingToken: string; deviceName: string; deviceType: string }) =>
    request<{ deviceId: string; clientId: string; token: string; wsUrl: string }>('/devices/pair', { method: 'POST', body: JSON.stringify(body) }),
  updateDevice: (id: string, body: { name: string }) =>
    request<{ ok: boolean }>(`/devices/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDevice: (id: string) =>
    request<{ ok: boolean }>(`/devices/${id}`, { method: 'DELETE' }),

  // Kanbans
  listKanbans: () => request<{ kanbans: Array<{ id: string; name: string; type: string; status: string; version: number; content: string }> }>('/kanbans'),
  createKanban: (body: { name: string; content?: string; type?: string }) =>
    request<{ kanban: { id: string; name: string } }>('/kanbans', { method: 'POST', body: JSON.stringify(body) }),
  updateKanban: (id: string, body: Partial<{ name: string; content: string; status: string }>) =>
    request<{ kanban: { id: string } }>(`/kanbans/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteKanban: (id: string) =>
    request<{ ok: boolean }>(`/kanbans/${id}`, { method: 'DELETE' }),
  pushKanban: (id: string, body?: { deviceId?: string }) =>
    request<{ delivery?: { id: string }; deliveries?: Array<{ id: string }> }>(`/kanbans/${id}/push`, { method: 'POST', body: JSON.stringify(body ?? {}) }),

  // Subscriptions
  listSubscriptions: (params: { displayId?: string; kanbanId?: string }) => {
    const qs = new URLSearchParams();
    if (params.displayId) qs.set('displayId', params.displayId);
    if (params.kanbanId) qs.set('kanbanId', params.kanbanId);
    return request<{ subscriptions: Array<{ id: string; displayId: string; kanbanId: string; mode: string; priority: number; enabled: boolean }> }>(`/subscriptions?${qs}`);
  },
  createSubscription: (body: { displayId: string; kanbanId: string; mode?: string; priority?: number }) =>
    request<{ subscription: { id: string } }>('/subscriptions', { method: 'POST', body: JSON.stringify(body) }),
  updateSubscription: (id: string, body: Partial<{ mode: string; priority: number; enabled: boolean }>) =>
    request<{ subscription: { id: string } }>(`/subscriptions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSubscription: (id: string) =>
    request<{ ok: boolean }>(`/subscriptions/${id}`, { method: 'DELETE' }),

  // Deliveries
  listDeliveries: (params?: { displayId?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.displayId) qs.set('displayId', params.displayId);
    if (params?.status) qs.set('status', params.status);
    return request<{ deliveries: Array<{ id: string; kanbanId: string; displayId: string; status: string; createdAt: string; deliveredAt?: string }> }>(`/deliveries?${qs}`);
  },
};
