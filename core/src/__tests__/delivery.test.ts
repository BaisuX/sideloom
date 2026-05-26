import { describe, it, expect, beforeEach } from 'vitest';
import { createDelivery, startDelivery, markDeliveryDelivered, markDeliveryFailed } from '../domain/delivery.js';
import { createKanban } from '../domain/kanban.js';
import { registerDisplayClient } from '../domain/client.js';
import { createMemoryStores, setStore } from '../infra/store.js';
import { eventBus } from '../infra/event-bus.js';
import { DomainEvent, type SideloomEvent } from '@sideloom/shared';

describe('Delivery state machine', () => {
  let kanbanId: string;
  let displayId: string;
  let clientId: string;

  beforeEach(() => {
    setStore(createMemoryStores());

    const kanban = createKanban({ name: 'Test', content: 'Hello' });
    kanbanId = kanban.id;

    const { client, displayId: dId } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Test Display',
    });
    displayId = dId;
    clientId = client.id;
  });

  it('creates delivery in pending state and emits kanban.push.requested', () => {
    const events: SideloomEvent[] = [];
    eventBus.subscribe(DomainEvent.KANBAN_PUSH_REQUESTED, (e) => events.push(e));

    const delivery = createDelivery({ kanbanId, displayId, clientId });
    expect(delivery.status).toBe('pending');
    expect(delivery.kanbanVersion).toBe(1);
    expect(delivery.contentSnapshot).toBe('Hello');
    expect(events).toHaveLength(1);
  });

  it('transitions pending → delivering and emits delivery.started', () => {
    const events: SideloomEvent[] = [];
    eventBus.subscribe(DomainEvent.DELIVERY_STARTED, (e) => events.push(e));

    const delivery = createDelivery({ kanbanId, displayId, clientId });
    const started = startDelivery(delivery.id);
    expect(started.status).toBe('delivering');
    expect(events).toHaveLength(1);
    expect(events[0].payload.deliveryId).toBe(delivery.id);
  });

  it('transitions delivering → delivered and emits delivery.succeeded', () => {
    const events: SideloomEvent[] = [];
    eventBus.subscribe(DomainEvent.DELIVERY_SUCCEEDED, (e) => events.push(e));

    const delivery = createDelivery({ kanbanId, displayId, clientId });
    startDelivery(delivery.id);
    const delivered = markDeliveryDelivered(delivery.id);
    expect(delivered.status).toBe('delivered');
    expect(delivered.deliveredAt).toBeDefined();
    expect(events).toHaveLength(1);
  });

  it('transitions delivering → failed and emits delivery.failed', () => {
    const events: SideloomEvent[] = [];
    eventBus.subscribe(DomainEvent.DELIVERY_FAILED, (e) => events.push(e));

    const delivery = createDelivery({ kanbanId, displayId, clientId });
    startDelivery(delivery.id);
    const failed = markDeliveryFailed(delivery.id);
    expect(failed.status).toBe('failed');
    expect(failed.failedAt).toBeDefined();
    expect(events).toHaveLength(1);
  });

  it('full event chain: kanban.push.requested → delivery.started → delivery.succeeded', () => {
    const chain: string[] = [];
    eventBus.subscribe('*', (e) => chain.push(e.type));

    const delivery = createDelivery({ kanbanId, displayId, clientId });
    startDelivery(delivery.id);
    markDeliveryDelivered(delivery.id);

    expect(chain).toContain('kanban.push.requested');
    expect(chain).toContain('delivery.started');
    expect(chain).toContain('delivery.succeeded');

    const startedIdx = chain.indexOf('delivery.started');
    const requestedIdx = chain.indexOf('kanban.push.requested');
    expect(startedIdx).toBeGreaterThan(requestedIdx);
  });

  it('cannot start delivery that is not pending', () => {
    const delivery = createDelivery({ kanbanId, displayId, clientId });
    startDelivery(delivery.id);
    expect(() => startDelivery(delivery.id)).toThrow(/Cannot start delivery/i);
  });

  it('throws on nonexistent delivery', () => {
    expect(() => startDelivery('nope')).toThrow();
    expect(() => markDeliveryDelivered('nope')).toThrow();
    expect(() => markDeliveryFailed('nope')).toThrow();
  });
});