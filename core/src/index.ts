import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { startHttpServer } from './api/server.js';
import { logger } from './infra/logger.js';

async function main(): Promise<void> {
  const { app, wsHub } = await startHttpServer();
  const nodeServer = app.server;

  const wss = new WebSocketServer({ server: nodeServer, path: config.wsPath });

  wss.on('connection', (ws, request) => {
    const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
    const token = url.searchParams.get('token') ?? undefined;
    wsHub.attachConnection(ws, token);
  });

  const shutdown = async () => {
    logger.info('core.shutdown');
    wss.close();
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error('core.fatal', { message: String(err) });
  process.exit(1);
});
