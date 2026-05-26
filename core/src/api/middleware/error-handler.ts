import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { logger } from '../../infra/logger.js';

export function errorHandler(
  error: FastifyError & { code?: string },
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  const code = error.code ?? 'INTERNAL_ERROR';
  const status =
    code === 'PAIRING_INVALID' ? 401 :
    code === 'KANBAN_NOT_FOUND' || code === 'DELIVERY_NOT_FOUND' ? 404 :
    code === 'UNAUTHORIZED' ? 401 :
    error.statusCode ?? 500;

  if (status >= 500) {
    logger.error('request.error', { code, message: error.message });
  }

  reply.status(status).send({
    error: {
      code,
      message: error.message ?? 'Unexpected error',
    },
  });
}
