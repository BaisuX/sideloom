import { randomUUID } from 'node:crypto';
import type { SideloomClient, ClientRole } from '@sideloom/shared';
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

  store.clients.create(client);
  store.displays.create({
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

export function registerApiClient(input: {
  name: string;
  role: ClientRole;
  apiToken?: string;
}): SideloomClient {
  const now = new Date().toISOString();
  const clientId = randomUUID();
  const bearerToken = input.apiToken ?? `sl_${randomUUID().replace(/-/g, '')}`;

  const kind = input.role === 'producer' ? 'sdk' : input.role === 'controller' ? 'web' : 'cli';

  const client: SideloomClient = {
    id: clientId,
    name: input.name,
    kind,
    role: input.role,
    capabilities: ['push'],
    token: bearerToken,
    status: 'online',
    lastSeenAt: now,
    createdAt: now,
  };

  store.clients.create(client);

  eventBus.publish(
    createDomainEvent(DomainEvent.CLIENT_REGISTERED, {
      clientId,
      role: input.role,
    }),
  );
  eventBus.publish(
    createDomainEvent(DomainEvent.CLIENT_AUTHENTICATED, {
      clientId,
      role: input.role,
    }),
  );

  return client;
}

export function authenticateClient(token: string): SideloomClient | undefined {
  const client = getClientByToken(token);
  if (!client || client.status === 'revoked') return undefined;

  eventBus.publish(
    createDomainEvent(DomainEvent.CLIENT_AUTHENTICATED, {
      clientId: client.id,
      role: client.role,
    }),
  );

  store.clients.updateStatus(client.id, client.status);

  return client;
}

export function getClientByToken(token: string | undefined): SideloomClient | undefined {
  if (!token) return undefined;
  return store.clients.getByToken(token);
}

export function listDisplayClients(): SideloomClient[] {
  return store.clients.list().filter((c) => c.role === 'display');
}