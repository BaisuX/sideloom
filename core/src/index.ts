import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { startHttpServer } from './api/server.js';
import { logger } from './infra/logger.js';
import { getStore } from './infra/store.js';
import { closeDatabase } from './infra/database.js';

async function recoverState(): Promise<void> {
  const store = getStore();

  // 将所有 display 标记为 offline（Core 重启时 WS 连接已断开）
  for (const display of store.displays.list()) {
    if (display.status === 'online') {
      store.displays.update(display.id, { status: 'offline' });
    }
  }

  // 将所有 client 标记为 offline
  for (const client of store.clients.list()) {
    if (client.status === 'online') {
      store.clients.updateStatus(client.id, 'offline');
    }
  }

  logger.info('core.recovered', {
    clients: store.clients.list().length,
    displays: store.displays.list().length,
    kanbans: store.kanbans.list().length,
    deliveries: store.deliveries.listByDisplay('_').length,
  });
}

async function main(): Promise<void> {
  await recoverState();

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
    closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error('core.fatal', { message: String(err) });
  process.exit(1);
});