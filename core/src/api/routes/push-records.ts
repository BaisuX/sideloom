import type { FastifyInstance } from 'fastify';
import { getDelivery } from '../../domain/delivery.js';
import { store } from '../../infra/store.js';

export async function pushRecordRoutes(app: FastifyInstance): Promise<void> {
  // GET /deliveries — 列出所有投递记录（支持 displayId/kanbanId 筛选）
  app.get<{
    Querystring: { displayId?: string; kanbanId?: string; status?: string };
  }>('/deliveries', async (request) => {
    const { displayId, kanbanId, status } = request.query;
    let deliveries = displayId
      ? store.deliveries.listByDisplay(displayId)
      : store.deliveries.list();
    if (kanbanId) {
      deliveries = deliveries.filter((d) => d.kanbanId === kanbanId);
    }
    if (status) {
      deliveries = deliveries.filter((d) => d.status === status);
    }
    return { deliveries };
  });

  app.get<{ Params: { id: string } }>('/push-records/:id', async (request, reply) => {
    const delivery = getDelivery(request.params.id);
    if (!delivery) {
      return reply.status(404).send({
        error: { code: 'DELIVERY_NOT_FOUND', message: 'Push record not found' },
      });
    }
    return { delivery, pushRecord: delivery };
  });
}
