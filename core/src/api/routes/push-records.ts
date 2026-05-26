import type { FastifyInstance } from 'fastify';
import { getDelivery } from '../../domain/delivery.js';

export async function pushRecordRoutes(app: FastifyInstance): Promise<void> {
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
