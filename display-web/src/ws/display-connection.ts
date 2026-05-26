import {
  WsTransportEvent,
  type KanbanAckPayload,
  type KanbanUpdatePayload,
  type SnapshotRestorePayload,
  type WsMessageFrame,
} from '@sideloom/shared';
import { resolveWsUrl } from '../config.js';

export type DisplayConnectionCallbacks = {
  onOpen?: () => void;
  onClose?: () => void;
  onKanbanUpdate?: (payload: KanbanUpdatePayload, frame: WsMessageFrame) => void;
  onSnapshotRestore?: (payload: SnapshotRestorePayload, frame: WsMessageFrame) => void;
};

const MAX_BACKOFF_MS = 30_000;
const HEARTBEAT_INTERVAL_MS = 30_000;
const STALE_THRESHOLD_MS = 90_000;

export class DisplayConnection {
  private ws: WebSocket | null = null;
  private retryAttempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;

  constructor(
    private readonly storedWsUrl: string,
    private readonly callbacks: DisplayConnectionCallbacks,
  ) {}

  connect(): void {
    this.intentionalClose = false;
    if (this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) {
      return;
    }
    this.openSocket();
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.clearHeartbeat();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      this.ws.close();
      this.ws = null;
    }
  }

  sendAck(payload: KanbanAckPayload): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const frame: WsMessageFrame<KanbanAckPayload> = {
      event: WsTransportEvent.KANBAN_ACK,
      version: 1,
      id: crypto.randomUUID(),
      payload,
    };
    this.ws.send(JSON.stringify(frame));
  }

  private openSocket(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.clearHeartbeat();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      this.ws.close();
      this.ws = null;
    }

    const url = resolveWsUrl(this.storedWsUrl);
    this.ws = new WebSocket(url);
    this.lastMessageAt = Date.now();

    this.ws.onopen = () => {
      this.retryAttempt = 0;
      this.lastMessageAt = Date.now();
      this.startHeartbeat();
      this.callbacks.onOpen?.();
    };

    this.ws.onclose = () => {
      this.clearHeartbeat();
      this.callbacks.onClose?.();
      if (!this.intentionalClose) this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };

    this.ws.onmessage = (ev) => {
      this.lastMessageAt = Date.now();
      try {
        const frame = JSON.parse(String(ev.data)) as WsMessageFrame;
        if (frame.event === WsTransportEvent.KANBAN_UPDATE) {
          this.callbacks.onKanbanUpdate?.(frame.payload as KanbanUpdatePayload, frame);
        } else if (frame.event === WsTransportEvent.SNAPSHOT_RESTORE) {
          this.callbacks.onSnapshotRestore?.(frame.payload as SnapshotRestorePayload, frame);
        }
      } catch {
        // ignore malformed frames
      }
    };
  }

  private startHeartbeat(): void {
    this.clearHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (Date.now() - this.lastMessageAt > STALE_THRESHOLD_MS) {
        this.ws?.close();
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    const delay = Math.min(1000 * 2 ** this.retryAttempt, MAX_BACKOFF_MS);
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => this.openSocket(), delay);
  }
}
