const STORAGE_KEYS = {
  coreBaseUrl: 'sideloom.coreBaseUrl',
  token: 'sideloom.bearerToken',
  deviceName: 'sideloom.deviceName',
  displayId: 'sideloom.displayId',
  clientId: 'sideloom.clientId',
  wsUrl: 'sideloom.wsUrl',
} as const;

export { STORAGE_KEYS };

/** 开发环境经 Vite 代理访问 Core；生产可配置完整 URL */
export function getDefaultCoreBaseUrl(): string {
  if (import.meta.env.VITE_CORE_BASE_URL) {
    return import.meta.env.VITE_CORE_BASE_URL.replace(/\/$/, '');
  }
  return '';
}

export function resolveApiUrl(path: string): string {
  const base = getStoredCoreBaseUrl() || getDefaultCoreBaseUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}/api${normalized}`;
}

export function getStoredCoreBaseUrl(): string {
  return localStorage.getItem(STORAGE_KEYS.coreBaseUrl) ?? '';
}

export function setStoredCoreBaseUrl(url: string): void {
  localStorage.setItem(STORAGE_KEYS.coreBaseUrl, url.replace(/\/$/, ''));
}

export function getStoredToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.token);
}

export function saveSession(data: {
  token: string;
  deviceName: string;
  displayId: string;
  clientId: string;
  wsUrl: string;
  coreBaseUrl: string;
}): void {
  localStorage.setItem(STORAGE_KEYS.token, data.token);
  localStorage.setItem(STORAGE_KEYS.deviceName, data.deviceName);
  localStorage.setItem(STORAGE_KEYS.displayId, data.displayId);
  localStorage.setItem(STORAGE_KEYS.clientId, data.clientId);
  localStorage.setItem(STORAGE_KEYS.wsUrl, data.wsUrl);
  localStorage.setItem(STORAGE_KEYS.coreBaseUrl, data.coreBaseUrl);
}

export function clearSession(): void {
  for (const key of Object.values(STORAGE_KEYS)) {
    localStorage.removeItem(key);
  }
}

export function getSession(): {
  token: string;
  deviceName: string;
  displayId: string;
  clientId: string;
  wsUrl: string;
  coreBaseUrl: string;
} | null {
  const token = getStoredToken();
  if (!token) return null;
  const deviceName = localStorage.getItem(STORAGE_KEYS.deviceName);
  const displayId = localStorage.getItem(STORAGE_KEYS.displayId);
  const clientId = localStorage.getItem(STORAGE_KEYS.clientId);
  const wsUrl = localStorage.getItem(STORAGE_KEYS.wsUrl);
  const coreBaseUrl = getStoredCoreBaseUrl();
  if (!deviceName || !displayId || !clientId || !wsUrl) return null;
  return { token, deviceName, displayId, clientId, wsUrl, coreBaseUrl };
}

export function resolveWsUrl(storedWsUrl: string): string {
  const token = getStoredToken();
  if (!token) return storedWsUrl;

  if (import.meta.env.DEV) {
    // 开发环境直连 Core，避免 Vite WS 代理在频繁重连时 EPIPE/ECONNRESET
    const coreBase = getStoredCoreBaseUrl() || import.meta.env.VITE_CORE_BASE_URL || '';
    if (coreBase) {
      const wsBase = coreBase.replace(/^http/i, 'ws');
      return `${wsBase.replace(/\/$/, '')}/ws?token=${encodeURIComponent(token)}`;
    }
    const port = import.meta.env.VITE_CORE_PORT ?? '3000';
    return `ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(token)}`;
  }

  if (storedWsUrl.includes('token=')) return storedWsUrl;
  const sep = storedWsUrl.includes('?') ? '&' : '?';
  return `${storedWsUrl}${sep}token=${encodeURIComponent(token)}`;
}
