import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer } from '../api/server.js';
import { createMemoryStores, setStore } from '../infra/store.js';
import { eventBus } from '../infra/event-bus.js';
import { WsTransportEvent, type WsMessageFrame } from '@sideloom/shared';
import { registerDisplayClient } from '../domain/client.js';
import { createKanban } from '../domain/kanban.js';
import { startDelivery, createDelivery, markDeliveryDelivered } from '../domain/delivery.js';
import { store } from '../infra/store.js';
import type { FastifyInstance } from 'fastify';

const TEST_PORT = 13997;

function collectWsMessages(ws: WebSocket): WsMessageFrame[] {
  const messages: WsMessageFrame[] = [];
  ws.on('message', (data) => {
    try { messages.push(JSON.parse(data.toString())); } catch {}
  });
  return messages;
}

function waitForMessage(messages: WsMessageFrame[], event: string, timeout = 3000): Promise<WsMessageFrame> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      const found = messages.find((m) => m.event === event);
      if (found) return resolve(found);
      if (Date.now() - start > timeout) return reject(new Error(`Timeout waiting for ${event}`));
      setTimeout(check, 50);
    };
    check();
  });
}

function waitForWsOpen(ws: WebSocket, timeout = 3000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS open timeout')), timeout);
    ws.once('open', () => { clearTimeout(timer); resolve(); });
    ws.once('error', (err) => { clearTimeout(timer); reject(err); });
  });
}

describe('E2E integration: pair → connect → push → ack', () => {
  let app: FastifyInstance;
  let wss: WebSocketServer;
  let baseUrl: string;

  beforeEach(async () => {
    setStore(createMemoryStores());

    const created = await createServer();
    app = created.app;
    const wsHub = created.wsHub;

    await app.listen({ host: '127.0.0.1', port: TEST_PORT });
    baseUrl = `http://127.0.0.1:${TEST_PORT}/api`;

    wss = new WebSocketServer({ server: app.server, path: '/ws' });
    wss.on('connection', (ws, request) => {
      const url = new URL(request.url ?? '/', `http://127.0.0.1:${TEST_PORT}`);
      const token = url.searchParams.get('token') ?? undefined;
      wsHub.attachConnection(ws, token);
    });
  }, 15000);

  afterEach(async () => {
    wss.close();
    await app.close();
  }, 15000);

  it('pairs a display, connects via WS, pushes content, and receives ACK', async () => {
    // Step 1: Pair a display device
    const pairRes = await fetch(`${baseUrl}/devices/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: 'sideloom-dev-pair', deviceName: 'Test Display' }),
    });
    expect(pairRes.status).toBe(200);
    const pairData = await pairRes.json() as any;
    expect(pairData.token).toMatch(/^sl_/);

    // Step 2: Connect via WebSocket and start collecting messages immediately
    const wsUrl = `ws://127.0.0.1:${TEST_PORT}/ws?token=${encodeURIComponent(pairData.token)}`;
    const ws = new WebSocket(wsUrl);
    const messages = collectWsMessages(ws);
    await waitForWsOpen(ws);

    // Wait for device:online message
    const onlineMsg = await waitForMessage(messages, WsTransportEvent.DEVICE_ONLINE);
    expect(onlineMsg.event).toBe(WsTransportEvent.DEVICE_ONLINE);

    // Step 3: Register an API client for pushing
    const regRes = await fetch(`${baseUrl}/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Obsidian', role: 'producer' }),
    });
    expect(regRes.status).toBe(200);
    const regData = await regRes.json() as any;
    const apiToken = regData.token;

    // Step 4: Push content
    const pushRes = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify({ content: '## Hello World', name: 'Test Push' }),
    });
    expect(pushRes.status).toBe(200);
    const pushData = await pushRes.json() as any;
    expect(pushData.delivery?.status ?? pushData.deliveries?.[0]?.status).toBe('delivering');

    // Step 5: Display receives kanban:update via WS
    const updateMsg = await waitForMessage(messages, WsTransportEvent.KANBAN_UPDATE);
    expect((updateMsg.payload as any).content).toBe('## Hello World');

    // Step 6: Display sends kanban:ack
    const deliveryId = (updateMsg.payload as any).deliveryId;
    const kanbanId = (updateMsg.payload as any).kanbanId;
    ws.send(JSON.stringify({
      event: WsTransportEvent.KANBAN_ACK,
      version: 1,
      id: 'msg_ack_1',
      payload: {
        kanbanId,
        pushRecordId: deliveryId,
        receivedAt: new Date().toISOString(),
      },
    }));

    // Step 7: Verify delivery is now delivered
    await new Promise((r) => setTimeout(r, 200));
    const recordRes = await fetch(`${baseUrl}/push-records/${deliveryId}`, {
      headers: { Authorization: `Bearer ${apiToken}` },
    });
    expect(recordRes.status).toBe(200);
    const recordData = await recordRes.json() as any;
    expect(recordData.delivery.status).toBe('delivered');

    ws.close();
  }, 20000);

  it('pushes to all online displays when no subscription or target device is configured', async () => {
    const pairDisplay = async (name: string) => {
      const pairRes = await fetch(`${baseUrl}/devices/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairingToken: 'sideloom-dev-pair', deviceName: name }),
      });
      expect(pairRes.status).toBe(200);
      return pairRes.json() as Promise<any>;
    };

    const displayA = await pairDisplay('Display A');
    const displayB = await pairDisplay('Display B');

    const wsA = new WebSocket(`ws://127.0.0.1:${TEST_PORT}/ws?token=${encodeURIComponent(displayA.token)}`);
    const wsB = new WebSocket(`ws://127.0.0.1:${TEST_PORT}/ws?token=${encodeURIComponent(displayB.token)}`);
    const messagesA = collectWsMessages(wsA);
    const messagesB = collectWsMessages(wsB);
    await Promise.all([waitForWsOpen(wsA), waitForWsOpen(wsB)]);
    await Promise.all([
      waitForMessage(messagesA, WsTransportEvent.DEVICE_ONLINE),
      waitForMessage(messagesB, WsTransportEvent.DEVICE_ONLINE),
    ]);

    const regRes = await fetch(`${baseUrl}/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Obsidian', role: 'producer' }),
    });
    expect(regRes.status).toBe(200);
    const regData = await regRes.json() as any;

    const pushRes = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ content: '## Broadcast', name: 'Broadcast Push' }),
    });
    expect(pushRes.status).toBe(200);

    const updateA = await waitForMessage(messagesA, WsTransportEvent.KANBAN_UPDATE);
    const updateB = await waitForMessage(messagesB, WsTransportEvent.KANBAN_UPDATE);
    expect((updateA.payload as any).content).toBe('## Broadcast');
    expect((updateB.payload as any).content).toBe('## Broadcast');

    wsA.close();
    wsB.close();
  }, 20000);

  it('health endpoint returns ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const data = await res.json() as any;
    expect(data.ok).toBe(true);
    expect(data.service).toBe('sideloom-core');
  });

  it('rejects unauthenticated requests to protected routes', async () => {
    const res = await fetch(`${baseUrl}/kanbans`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test' }) });
    expect(res.status).toBe(401);
  });

  it('event chain: kanban.push.requested → delivery.started → delivery.succeeded', () => {
    const chain: string[] = [];
    eventBus.subscribe('*', (e) => chain.push(e.type));

    const { client } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'E2E Display',
    });
    const display2 = store.displays.findByClientId(client.id);
    const kanban = createKanban({ name: 'Chain Test', content: 'Content' });

    if (!display2) return;

    const delivery = createDelivery({ kanbanId: kanban.id, displayId: display2.id, clientId: client.id });

    startDelivery(delivery.id);
    markDeliveryDelivered(delivery.id);

    const requestedIdx = chain.indexOf('kanban.push.requested');
    const startedIdx = chain.indexOf('delivery.started');
    const succeededIdx = chain.indexOf('delivery.succeeded');

    expect(requestedIdx).toBeGreaterThanOrEqual(0);
    expect(startedIdx).toBeGreaterThan(requestedIdx);
    expect(succeededIdx).toBeGreaterThan(startedIdx);
  });
});
