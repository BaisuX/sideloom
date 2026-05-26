import type { FastifyInstance } from 'fastify';
import {
  createKanban,
  deleteKanban,
  getKanban,
  listKanbans,
  updateKanban,
} from '../../domain/kanban.js';

export async function kanbanRoutes(app: FastifyInstance): Promise<void> {
  app.get('/kanbans', async () => ({ kanbans: listKanbans() }));

  app.get<{ Params: { id: string } }>('/kanbans/:id', async (request, reply) => {
    const kanban = getKanban(request.params.id);
    if (!kanban) {
      return reply.status(404).send({
        error: { code: 'KANBAN_NOT_FOUND', message: 'Kanban not found' },
      });
    }
    return { kanban };
  });

  app.post<{
    Body: { name: string; type?: string; content?: string; config?: Record<string, unknown> };
  }>('/kanbans', async (request) => {
    const body = request.body ?? {};
    const kanban = createKanban({
      name: body.name ?? 'Untitled',
      type: body.type as import('@sideloom/shared').KanbanType | undefined,
      content: body.content,
      config: body.config,
    });
    return { kanban };
  });

  app.put<{
    Params: { id: string };
    Body: Partial<{ name: string; content: string; config: Record<string, unknown>; status: string }>;
  }>('/kanbans/:id', async (request, reply) => {
    try {
      const kanban = updateKanban(request.params.id, {
        name: request.body?.name,
        content: request.body?.content,
        config: request.body?.config,
        status: request.body?.status as import('@sideloom/shared').KanbanStatus | undefined,
      });
      return { kanban };
    } catch (err) {
      const e = err as Error & { code?: string };
      return reply.status(404).send({ error: { code: e.code, message: e.message } });
    }
  });

  app.delete<{ Params: { id: string } }>('/kanbans/:id', async (request, reply) => {
    try {
      deleteKanban(request.params.id);
      return { ok: true };
    } catch (err) {
      const e = err as Error & { code?: string };
      return reply.status(404).send({ error: { code: e.code, message: e.message } });
    }
  });
}
