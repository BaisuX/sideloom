import { randomUUID } from 'node:crypto';
import type { SideloomClient } from '@sideloom/shared';
import { DomainEvent } from '@sideloom/shared';
import { config } from '../config.js';
import { eventBus } from '../infra/event-bus.js';
import { store } from '../infra/store.js';
import { createDomainEvent } from './events.js';

export function validatePairingToken(token: string): boolean {
  return token === config.devPairingToken;
}

export function registerDisplayClient(input: {
  deviceName: string;
  deviceType?: string;
  pairingToken: string;
}): { client: SideloomClient; displayId: string; wsUrl: string } {
  if (!validatePairingToken(input.pairingToken)) {
    throw Object.assign(new Error('Invalid pairing token'), { code: 'PAIRING_INVALID' });
  }

  const now = new Date().toISOString();
  const clientId = randomUUID();
  const displayId = randomUUID();
  const bearerToken = `sl_${randomUUID().replace(/-/g, '')}`;

  const client: SideloomClient = {
    id: clientId,
    name: input.deviceName,
    kind: input.deviceType === 'tablet' ? 'tablet' : 'browser-display',
    role: 'display',
    capabilities: ['markdown'],
    token: bearerToken,
    status: 'offline',
    lastSeenAt: now,
    createdAt: now,
  };

  store.clients.set(clientId, client);
  store.tokens.set(bearerToken, clientId);
  store.displays.set(displayId, {
    id: displayId,
    clientId,
    name: input.deviceName,
    status: 'offline',
    capabilities: client.capabilities,
    lastSeenAt: now,
  });

  eventBus.publish(
    createDomainEvent(DomainEvent.DEVICE_PAIRED, {
      clientId,
      displayId,
      name: input.deviceName,
    }),
  );
  eventBus.publish(
    createDomainEvent(DomainEvent.CLIENT_REGISTERED, {
      clientId,
      role: 'display',
    }),
  );

  return {
    client,
    displayId,
    wsUrl: `ws://${config.publicHost}:${config.port}${config.wsPath}`,
  };
}

export function getClientByToken(token: string | undefined): SideloomClient | undefined {
  if (!token) return undefined;
  const clientId = store.tokens.get(token);
  if (!clientId) return undefined;
  return store.clients.get(clientId);
}

export function listDisplayClients(): SideloomClient[] {
  return [...store.clients.values()].filter((c) => c.role === 'display');
}
