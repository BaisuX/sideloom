import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  DomainEvent,
  WsTransportEvent,
  type KanbanAckPayload,
  type KanbanUpdatePayload,
  type WsMessageFrame,
} from '@sideloom/shared';
import { config } from '../config.js';
import { getClientByToken } from '../domain/client.js';
import { markDeliveryDelivered } from '../domain/delivery.js';
import { createDomainEvent } from '../domain/events.js';
import { eventBus } from '../infra/event-bus.js';
import { store } from '../infra/store.js';
import { logger } from '../infra/logger.js';

type DisplayConnection = {
  ws: WebSocket;
  clientId: string;
  displayId: string;
};

export class WsHub {
  private readonly connections = new Map<string, DisplayConnection>();

  register(displayId: string, conn: DisplayConnection): void {
    const existing = this.connections.get(displayId);
    if (existing && existing.ws !== conn.ws && existing.ws.readyState === existing.ws.OPEN) {
      existing.ws.removeAllListeners('close');
      existing.ws.close(1000, 'replaced');
    }
    this.connections.set(displayId, conn);
    const display = store.displays.getById(displayId);
    if (display) {
      store.displays.update(displayId, { status: 'online' });
    }
    const client = store.clients.getById(conn.clientId);
    if (client) {
      store.clients.updateStatus(conn.clientId, 'online');
    }

    eventBus.publish(
      createDomainEvent(DomainEvent.CLIENT_CONNECTED, {
        clientId: conn.clientId,
      }),
    );
    eventBus.publish(
      createDomainEvent(DomainEvent.DEVICE_CONNECTED, { displayId, clientId: conn.clientId }),
    );
    eventBus.publish(
      createDomainEvent(DomainEvent.CLIENT_AUTHENTICATED, {
        clientId: conn.clientId,
        role: 'display',
      }),
    );
    this.sendToDisplay(displayId, WsTransportEvent.DEVICE_ONLINE, {
      deviceId: displayId,
      name: display?.name,
    });
    this.restoreSnapshot(displayId);
  }

  unregister(displayId: string): void {
    const conn = this.connections.get(displayId);
    if (!conn) return;
    this.connections.delete(displayId);
    store.displays.update(displayId, { status: 'offline' });
    store.clients.updateStatus(conn.clientId, 'offline');
    eventBus.publish(
      createDomainEvent(DomainEvent.CLIENT_DISCONNECTED, { clientId: conn.clientId }),
    );
    eventBus.publish(
      createDomainEvent(DomainEvent.DEVICE_DISCONNECTED, { displayId }),
    );
  }

  authenticate(token: string | undefined): { clientId: string; displayId: string } | null {
    const client = getClientByToken(token);
    if (!client || client.role !== 'display') return null;
    const display = store.displays.findByClientId(client.id);
    if (!display) return null;
    return { clientId: client.id, displayId: display.id };
  }

  handleMessage(displayId: string, raw: string): void {
    let frame: WsMessageFrame;
    try {
      frame = JSON.parse(raw) as WsMessageFrame;
    } catch {
      logger.warn('ws.invalid_json', { displayId });
      return;
    }

    if (frame.event === WsTransportEvent.KANBAN_ACK) {
      const payload = frame.payload as KanbanAckPayload;
      const deliveryId = payload.pushRecordId;
      if (deliveryId) {
        markDeliveryDelivered(deliveryId);
        store.displays.update(displayId, {
          lastAckAt: payload.receivedAt,
          currentKanbanId: payload.kanbanId,
        });
      }
    }
  }

  sendKanbanUpdate(displayId: string, payload: KanbanUpdatePayload): void {
    this.sendToDisplay(displayId, WsTransportEvent.KANBAN_UPDATE, payload);
  }

  restoreSnapshot(displayId: string): void {
    const snap = store.snapshots.getLatest(displayId);
    if (!snap) return;
    this.sendToDisplay(displayId, WsTransportEvent.SNAPSHOT_RESTORE, {
      kanbanId: snap.kanbanId,
      content: snap.content,
      sequence: snap.sequence,
    });
  }

  isDisplayOnline(displayId: string): boolean {
    const conn = this.connections.get(displayId);
    return !!conn && conn.ws.readyState === conn.ws.OPEN;
  }

  listOnlineDisplayIds(): string[] {
    return [...this.connections.entries()]
      .filter(([, conn]) => conn.ws.readyState === conn.ws.OPEN)
      .map(([displayId]) => displayId);
  }

  private sendToDisplay(
    displayId: string,
    event: string,
    payload: Record<string, unknown>,
  ): void {
    const conn = this.connections.get(displayId);
    if (!conn || conn.ws.readyState !== conn.ws.OPEN) {
      logger.warn('ws.display_offline', { displayId, event });
      return;
    }
    const frame: WsMessageFrame = {
      event,
      version: 1,
      id: `msg_${randomUUID()}`,
      payload,
    };
    conn.ws.send(JSON.stringify(frame));
  }

  attachConnection(ws: WebSocket, token: string | undefined): void {
    const auth = this.authenticate(token);
    if (!auth) {
      ws.close(4401, 'Unauthorized');
      return;
    }

    const conn: DisplayConnection = {
      ws,
      clientId: auth.clientId,
      displayId: auth.displayId,
    };
    this.register(auth.displayId, conn);

    ws.on('message', (data) => {
      this.handleMessage(auth.displayId, data.toString());
    });

    const heartbeat = setInterval(() => {
      if (ws.readyState === ws.OPEN) ws.ping();
      else clearInterval(heartbeat);
    }, config.wsHeartbeatMs);

    ws.on('pong', () => {
      const client = store.clients.getById(auth.clientId);
      if (client) {
        store.clients.updateStatus(auth.clientId, client.status);
      }
    });

    ws.on('close', () => {
      clearInterval(heartbeat);
      const current = this.connections.get(auth.displayId);
      if (current?.ws === ws) {
        this.unregister(auth.displayId);
      }
    });
  }
}
