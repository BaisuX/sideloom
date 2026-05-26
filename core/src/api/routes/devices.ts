import type { FastifyInstance } from 'fastify';
import type { PairDeviceRequest, ClientRole } from '@sideloom/shared';
import { buildWsUrl, config } from '../../config.js';
import { listDisplayClients, registerApiClient, registerDisplayClient } from '../../domain/client.js';
import { store } from '../../infra/store.js';

export async function deviceRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: PairDeviceRequest }>('/devices/pair', async (request, reply) => {
    const { pairingToken, deviceName, deviceType } = request.body ?? {};
    if (!pairingToken || !deviceName) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'pairingToken and deviceName are required' },
      });
    }

    try {
      const { client, displayId } = registerDisplayClient({
        pairingToken,
        deviceName,
        deviceType,
      });
      return {
        deviceId: displayId,
        clientId: client.id,
        displayId,
        token: client.token,
        wsUrl: buildWsUrl(client.token),
      };
    } catch (err) {
      const e = err as Error & { code?: string };
      return reply.status(401).send({
        error: { code: e.code ?? 'PAIRING_FAILED', message: e.message },
      });
    }
  });

  app.post<{
    Body: { name: string; role: ClientRole; apiToken?: string };
  }>('/devices/register', async (request, reply) => {
    const { name, role, apiToken } = request.body ?? {};
    if (!name || !role) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'name and role are required' },
      });
    }
    if (role !== 'producer' && role !== 'controller') {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'role must be producer or controller' },
      });
    }
    const client = registerApiClient({ name, role, apiToken });
    return {
      clientId: client.id,
      token: client.token,
      role: client.role,
    };
  });

  app.get('/devices', async () => {
    const devices = listDisplayClients().map((client) => {
      const display = store.displays.findByClientId(client.id);
      return {
        deviceId: display?.id ?? client.id,
        clientId: client.id,
        name: client.name,
        status: client.status,
        lastSeenAt: client.lastSeenAt,
      };
    });
    return { devices };
  });
}

export function logDevPairingHint(): void {
  // eslint-disable-next-line no-console
  console.log(
    `\n[Sideloom] 开发配对码: ${config.devPairingToken}\n` +
      `  POST ${config.apiPrefix}/devices/pair\n`,
  );
}