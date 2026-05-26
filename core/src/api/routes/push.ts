import type { FastifyInstance } from 'fastify';
import { createDelivery } from '../../domain/delivery.js';
import {
  createKanban,
  findDisplayIdForClient,
  getKanban,
  resolveTargetDisplayId,
} from '../../domain/kanban.js';
import type { WsHub } from '../../ws/hub.js';

export async function pushRoutes(app: FastifyInstance, wsHub: WsHub): Promise<void> {
  app.post<{
    Params: { id: string };
    Body: { deviceId?: string; correlationId?: string };
  }>('/kanbans/:id/push', async (request, reply) => {
    const kanban = getKanban(request.params.id);
    if (!kanban) {
      return reply.status(404).send({
        error: { code: 'KANBAN_NOT_FOUND', message: 'Kanban not found' },
      });
    }

    const client = request.sideloomClient!;
    const displayId =
      resolveTargetDisplayId(request.body?.deviceId, client.id) ??
      findDisplayIdForClient(client.id);

    if (!displayId) {
      return reply.status(400).send({
        error: { code: 'NO_DISPLAY', message: 'No paired display available' },
      });
    }

    const delivery = createDelivery({
      kanbanId: kanban.id,
      displayId,
      clientId: client.id,
      correlationId: request.body?.correlationId,
    });

    wsHub.sendKanbanUpdate(displayId, {
      kanbanId: kanban.id,
      content: kanban.content,
      version: kanban.version,
      deliveryId: delivery.id,
    });

    return { delivery, pushRecordId: delivery.id };
  });

  app.post<{
    Body: {
      deviceId?: string;
      format?: string;
      content: string;
      correlationId?: string;
      name?: string;
    };
  }>('/push', async (request, reply) => {
    const body = request.body ?? {};
    if (!body.content) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'content is required' },
      });
    }

    const client = request.sideloomClient!;
    const displayId = resolveTargetDisplayId(body.deviceId);
    if (!displayId) {
      return reply.status(400).send({
        error: { code: 'NO_DISPLAY', message: 'No paired display available' },
      });
    }

    const kanban = createKanban({
      name: body.name ?? `Push ${new Date().toISOString()}`,
      content: body.content,
    });

    const delivery = createDelivery({
      kanbanId: kanban.id,
      displayId,
      clientId: client.id,
      correlationId: body.correlationId,
    });

    wsHub.sendKanbanUpdate(displayId, {
      kanbanId: kanban.id,
      content: kanban.content,
      version: kanban.version,
      deliveryId: delivery.id,
    });

    return { delivery, pushRecordId: delivery.id, kanban };
  });
}
