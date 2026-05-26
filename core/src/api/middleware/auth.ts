import type { FastifyReply, FastifyRequest } from 'fastify';
import { getClientByToken } from '../../domain/client.js';

const PUBLIC_PATHS = new Set(['/health', '/devices/pair', '/devices/register']);

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const path = request.url.replace(/^\/api/, '').split('?')[0] ?? '';
  if (PUBLIC_PATHS.has(path)) return;

  const header = request.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const client = getClientByToken(token);

  if (!client || client.status === 'revoked') {
    reply.status(401).send({
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing bearer token' },
    });
    return;
  }

  client.lastSeenAt = new Date().toISOString();
  request.sideloomClient = client;
}

declare module 'fastify' {
  interface FastifyRequest {
    sideloomClient?: import('@sideloom/shared').SideloomClient;
  }
}
