import type { FastifyInstance } from 'fastify';
import { DomainEvent } from '@sideloom/shared';
import { createDelivery, startDelivery } from '../../domain/delivery.js';
import {
  createKanban,
  findDisplayIdForClient,
  getKanban,
  resolveTargetDisplayId,
} from '../../domain/kanban.js';
import { resolveTargetDisplays } from '../../domain/subscription.js';
import { createDomainEvent } from '../../domain/events.js';
import { eventBus } from '../../infra/event-bus.js';
import { logger } from '../../infra/logger.js';
import type { WsHub } from '../../ws/hub.js';

/**
 * 推送到单个 Display（内部辅助）
 */
function pushToDisplay(
  wsHub: WsHub,
  kanban: { id: string; content: string; version: number },
  displayId: string,
  clientId: string,
  correlationId?: string,
) {
  const delivery = createDelivery({
    kanbanId: kanban.id,
    displayId,
    clientId,
    correlationId,
  });

  eventBus.publish(
    createDomainEvent(DomainEvent.KANBAN_PUSH_ACCEPTED, {
      deliveryId: delivery.id,
      kanbanId: kanban.id,
      displayId,
    }, { correlationId: delivery.correlationId }),
  );

  const activeDelivery = startDelivery(delivery.id);

  wsHub.sendKanbanUpdate(displayId, {
    kanbanId: kanban.id,
    content: kanban.content,
    version: kanban.version,
    deliveryId: activeDelivery.id,
  });

  return activeDelivery;
}

function resolveDefaultPushTargets(wsHub: WsHub, clientId: string): string[] {
  const onlineDisplayIds = wsHub.listOnlineDisplayIds();
  if (onlineDisplayIds.length > 0) {
    return onlineDisplayIds;
  }
  const pairedDisplayId = findDisplayIdForClient(clientId);
  return pairedDisplayId ? [pairedDisplayId] : [];
}

function pushToDisplays(
  wsHub: WsHub,
  kanban: { id: string; content: string; version: number },
  displayIds: string[],
  clientId: string,
  correlationId?: string,
) {
  return displayIds.map((displayId) =>
    pushToDisplay(wsHub, kanban, displayId, clientId, correlationId),
  );
}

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

    // 1) 优先通过 Subscription 路由
    const subDisplayIds = resolveTargetDisplays(kanban.id);

    if (subDisplayIds.length > 0) {
      const deliveries = pushToDisplays(wsHub, kanban, subDisplayIds, client.id, request.body?.correlationId);
      return { deliveries, pushRecordIds: deliveries.map((d) => d.id) };
    }

    // 2) 回退：使用 target_device（deprecated）
    const displayId = request.body?.deviceId
      ? resolveTargetDisplayId(request.body.deviceId, client.id)
      : undefined;

    if (displayId) {
      logger.warn('push.deprecated_fallback', {
        kanbanId: kanban.id,
        displayId,
        message: 'Using target_device fallback. Create a subscription instead.',
      });

      const delivery = pushToDisplay(wsHub, kanban, displayId, client.id, request.body?.correlationId);
      return {
        delivery,
        pushRecordId: delivery.id,
        deprecation: 'target_device is deprecated. Use subscriptions to route pushes.',
      };
    }

    // 3) 默认回退：推送给当前在线设备
    const onlineDisplayIds = resolveDefaultPushTargets(wsHub, client.id);
    if (onlineDisplayIds.length > 0) {
      const deliveries = pushToDisplays(wsHub, kanban, onlineDisplayIds, client.id, request.body?.correlationId);
      logger.warn('push.online_fallback', {
        kanbanId: kanban.id,
        displayIds: onlineDisplayIds,
        message: 'No subscription or target_device configured; pushed to online displays.',
      });
      return { deliveries, pushRecordIds: deliveries.map((d) => d.id), routedToOnlineDisplays: true };
    }

    eventBus.publish(
      createDomainEvent(DomainEvent.KANBAN_PUSH_REJECTED, {
        kanbanId: kanban.id,
        reason: 'no_display',
      }),
    );
    return reply.status(400).send({
      error: { code: 'NO_DISPLAY', message: 'No subscription, target device, or online display available' },
    });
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

    const kanban = createKanban({
      name: body.name ?? `Push ${new Date().toISOString()}`,
      content: body.content,
    });

    // 1) 优先通过 Subscription 路由
    const subDisplayIds = resolveTargetDisplays(kanban.id);

    if (subDisplayIds.length > 0) {
      const deliveries = pushToDisplays(wsHub, kanban, subDisplayIds, client.id, body.correlationId);
      return { kanban, deliveries, pushRecordIds: deliveries.map((d) => d.id) };
    }

    // 2) 回退：使用 target_device（deprecated）
    const displayId = body.deviceId ? resolveTargetDisplayId(body.deviceId) : undefined;
    if (displayId) {
      logger.warn('push.deprecated_fallback', {
        kanbanId: kanban.id,
        displayId,
        message: 'Using target_device fallback. Create a subscription instead.',
      });

      const delivery = pushToDisplay(wsHub, kanban, displayId, client.id, body.correlationId);
      return {
        delivery,
        pushRecordId: delivery.id,
        kanban,
        deprecation: 'target_device is deprecated. Use subscriptions to route pushes.',
      };
    }

    // 3) 默认回退：推送给当前在线设备
    const onlineDisplayIds = resolveDefaultPushTargets(wsHub, client.id);
    if (onlineDisplayIds.length > 0) {
      const deliveries = pushToDisplays(wsHub, kanban, onlineDisplayIds, client.id, body.correlationId);
      logger.warn('push.online_fallback', {
        kanbanId: kanban.id,
        displayIds: onlineDisplayIds,
        message: 'No subscription or target_device configured; pushed to online displays.',
      });
      return { kanban, deliveries, pushRecordIds: deliveries.map((d) => d.id), routedToOnlineDisplays: true };
    }

    eventBus.publish(
      createDomainEvent(DomainEvent.KANBAN_PUSH_REJECTED, {
        reason: 'no_display',
      }),
    );
    return reply.status(400).send({
      error: { code: 'NO_DISPLAY', message: 'No subscription, target device, or online display available' },
    });
  });
}
