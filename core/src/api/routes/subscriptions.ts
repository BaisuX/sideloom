import type { FastifyInstance } from 'fastify';
import type { SubscriptionMode } from '@sideloom/shared';
import {
  createSubscription,
  deleteSubscription,
  listSubscriptionsByDisplay,
  listSubscriptionsByKanban,
  updateSubscription,
} from '../../domain/subscription.js';

export async function subscriptionRoutes(app: FastifyInstance): Promise<void> {
  // POST /subscriptions — 创建订阅
  app.post<{
    Body: {
      displayId: string;
      kanbanId: string;
      mode?: SubscriptionMode;
      priority?: number;
    };
  }>('/subscriptions', async (request, reply) => {
    const body = request.body ?? {};
    if (!body.displayId || !body.kanbanId) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'displayId and kanbanId are required' },
      });
    }

    try {
      const sub = createSubscription({
        displayId: body.displayId,
        kanbanId: body.kanbanId,
        mode: body.mode,
        priority: body.priority,
      });
      return reply.status(201).send({ subscription: sub });
    } catch (err) {
      const e = err as Error & { code?: string };
      const status = e.code === 'DISPLAY_NOT_FOUND' || e.code === 'KANBAN_NOT_FOUND'
        ? 404
        : e.code === 'SUBSCRIPTION_EXISTS'
          ? 409
          : 400;
      return reply.status(status).send({ error: { code: e.code, message: e.message } });
    }
  });

  // GET /subscriptions?displayId=X&kanbanId=Y — 查询订阅
  app.get<{
    Querystring: { displayId?: string; kanbanId?: string };
  }>('/subscriptions', async (request) => {
    const { displayId, kanbanId } = request.query;
    if (displayId) {
      return { subscriptions: listSubscriptionsByDisplay(displayId) };
    }
    if (kanbanId) {
      return { subscriptions: listSubscriptionsByKanban(kanbanId) };
    }
    return { subscriptions: [] };
  });

  // PUT /subscriptions/:id — 更新订阅
  app.put<{
    Params: { id: string };
    Body: Partial<{ mode: SubscriptionMode; priority: number; enabled: boolean }>;
  }>('/subscriptions/:id', async (request, reply) => {
    try {
      const sub = updateSubscription(request.params.id, {
        mode: request.body?.mode,
        priority: request.body?.priority,
        enabled: request.body?.enabled,
      });
      return { subscription: sub };
    } catch (err) {
      const e = err as Error & { code?: string };
      return reply.status(404).send({ error: { code: e.code, message: e.message } });
    }
  });

  // DELETE /subscriptions/:id — 删除订阅
  app.delete<{ Params: { id: string } }>('/subscriptions/:id', async (request, reply) => {
    try {
      deleteSubscription(request.params.id);
      return { ok: true };
    } catch (err) {
      const e = err as Error & { code?: string };
      return reply.status(404).send({ error: { code: e.code, message: e.message } });
    }
  });
}
