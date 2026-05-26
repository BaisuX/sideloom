import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config, buildHttpBaseUrl } from '../config.js';
import { WsHub } from '../ws/hub.js';
import { authMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/error-handler.js';
import { deviceRoutes, logDevPairingHint } from './routes/devices.js';
import { kanbanRoutes } from './routes/kanbans.js';
import { pushRoutes } from './routes/push.js';
import { pushRecordRoutes } from './routes/push-records.js';
import { subscriptionRoutes } from './routes/subscriptions.js';
import { logger } from '../infra/logger.js';

export async function createServer() {
  const app = Fastify({ logger: false });
  const wsHub = new WsHub();

  await app.register(cors, { origin: true });

  app.setErrorHandler(errorHandler);

  await app.register(
    async (api) => {
      api.get('/health', async () => ({
        ok: true,
        service: 'sideloom-core',
        version: '0.1.0',
      }));

      await api.register(deviceRoutes);

      api.addHook('preHandler', authMiddleware);
      await api.register(kanbanRoutes);
      await api.register(subscriptionRoutes);
      await api.register(async (instance) => pushRoutes(instance, wsHub));
      await api.register(pushRecordRoutes);
    },
    { prefix: config.apiPrefix },
  );

  return { app, wsHub };
}

export async function startHttpServer() {
  const { app, wsHub } = await createServer();
  await app.listen({ host: config.host, port: config.port });
  logger.info('core.started', {
    http: buildHttpBaseUrl(),
    api: `${buildHttpBaseUrl()}${config.apiPrefix}`,
    ws: `ws://${config.publicHost}:${config.port}${config.wsPath}`,
  });
  logDevPairingHint();
  return { app, wsHub };
}
