import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../infra/event-bus.js';
import type { SideloomEvent } from '@sideloom/shared';

describe('EventBus', () => {
  let bus: EventBus;

  beforeEach(() => {
    bus = new EventBus();
  });

  it('publishes events to subscribed handlers', () => {
    const received: SideloomEvent[] = [];
    bus.subscribe('test.event', (e) => received.push(e));

    bus.publish({ id: 'evt_1', type: 'test.event', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });
    expect(received).toHaveLength(1);
    expect(received[0].id).toBe('evt_1');
  });

  it('supports wildcard subscription', () => {
    const received: SideloomEvent[] = [];
    bus.subscribe('*', (e) => received.push(e));

    bus.publish({ id: 'evt_1', type: 'a.b', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });
    bus.publish({ id: 'evt_2', type: 'c.d', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });
    expect(received).toHaveLength(2);
  });

  it('unsubscribe stops delivering events', () => {
    const received: SideloomEvent[] = [];
    const unsub = bus.subscribe('test.event', (e) => received.push(e));

    bus.publish({ id: 'evt_1', type: 'test.event', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });
    unsub();
    bus.publish({ id: 'evt_2', type: 'test.event', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });

    expect(received).toHaveLength(1);
  });

  it('unsubscribe method works directly', () => {
    const received: SideloomEvent[] = [];
    const handler = (e: SideloomEvent) => received.push(e);
    bus.subscribe('test.event', handler);

    bus.publish({ id: 'evt_1', type: 'test.event', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });
    bus.unsubscribe('test.event', handler);
    bus.publish({ id: 'evt_2', type: 'test.event', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });

    expect(received).toHaveLength(1);
  });

  it('does not deliver to handlers of different event types', () => {
    const received: SideloomEvent[] = [];
    bus.subscribe('other.event', (e) => received.push(e));

    bus.publish({ id: 'evt_1', type: 'test.event', version: 1, occurredAt: '', source: { type: 'system' }, payload: {} });
    expect(received).toHaveLength(0);
  });
});
