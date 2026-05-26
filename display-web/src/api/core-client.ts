import type { ApiErrorBody, PairDeviceRequest, PairDeviceResponse } from '@sideloom/shared';
import { resolveApiUrl } from '../config.js';

async function parseJson<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T | ApiErrorBody;
  if (!response.ok) {
    const err = data as ApiErrorBody;
    throw new Error(err.error?.message ?? `HTTP ${response.status}`);
  }
  return data as T;
}

export async function pairDevice(
  body: PairDeviceRequest,
  coreBaseUrl?: string,
): Promise<PairDeviceResponse> {
  const url = coreBaseUrl
    ? `${coreBaseUrl.replace(/\/$/, '')}/api/devices/pair`
    : resolveApiUrl('/devices/pair');

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseJson<PairDeviceResponse>(response);
}

export async function checkCoreHealth(coreBaseUrl?: string): Promise<boolean> {
  try {
    const url = coreBaseUrl
      ? `${coreBaseUrl.replace(/\/$/, '')}/api/health`
      : resolveApiUrl('/health');
    const res = await fetch(url);
    const data = await res.json();
    return res.ok && (data as { ok?: boolean }).ok === true;
  } catch {
    return false;
  }
}
