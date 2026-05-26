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

  app.put<{
    Params: { id: string };
    Body: { name: string };
  }>('/devices/:id', async (request, reply) => {
    const { id } = request.params;
    const { name } = request.body ?? {};
    if (!name) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'name is required' },
      });
    }

    const display = store.displays.getById(id);
    if (!display) {
      return reply.status(404).send({
        error: { code: 'DISPLAY_NOT_FOUND', message: 'Display not found' },
      });
    }

    store.displays.update(id, { name });
    store.clients.update(display.clientId, { name });
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/devices/:id', async (request, reply) => {
    const { id } = request.params;
    const display = store.displays.getById(id);
    if (!display) {
      return reply.status(404).send({
        error: { code: 'DISPLAY_NOT_FOUND', message: 'Display not found' },
      });
    }

    // 1. 删除关联的订阅
    const subs = store.subscriptions.listByDisplay(id);
    for (const sub of subs) {
      store.subscriptions.delete(sub.id);
    }

    // 2. 删除快照
    store.snapshots.deleteByDisplay(id);

    // 3. 删除投递记录
    store.deliveries.deleteByDisplay(id);

    // 4. 删除 display 记录
    store.displays.delete(id);

    // 5. 删除 client 记录
    store.clients.delete(display.clientId);

    return { ok: true };
  });
}

export function logDevPairingHint(): void {
  // eslint-disable-next-line no-console
  console.log(
    `\n[Sideloom] 开发配对码: ${config.devPairingToken}\n` +
      `  POST ${config.apiPrefix}/devices/pair\n`,
  );
}