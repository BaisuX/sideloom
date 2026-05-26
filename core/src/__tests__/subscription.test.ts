import { describe, it, expect, beforeEach } from 'vitest';
import { createMemoryStores, setStore } from '../infra/store.js';
import { store } from '../infra/store.js';
import { registerDisplayClient } from '../domain/client.js';
import { createKanban } from '../domain/kanban.js';
import { createDelivery, startDelivery } from '../domain/delivery.js';
import {
  createSubscription,
  updateSubscription,
  deleteSubscription,
  resolveTargetDisplays,
  listSubscriptionsByDisplay,
  listSubscriptionsByKanban,
} from '../domain/subscription.js';
import { eventBus } from '../infra/event-bus.js';

beforeEach(() => {
  setStore(createMemoryStores());
});

describe('DisplaySubscription domain', () => {
  function setupDisplayAndKanban() {
    const { client } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Test Display',
    });
    const display = store.displays.findByClientId(client.id)!;
    const kanban = createKanban({ name: 'Test Kanban', content: 'Hello' });
    return { client, display, kanban };
  }

  it('creates a subscription between display and kanban', () => {
    const { display, kanban } = setupDisplayAndKanban();
    const sub = createSubscription({
      displayId: display.id,
      kanbanId: kanban.id,
      mode: 'pinned',
      priority: 5,
    });

    expect(sub.id).toBeTruthy();
    expect(sub.displayId).toBe(display.id);
    expect(sub.kanbanId).toBe(kanban.id);
    expect(sub.mode).toBe('pinned');
    expect(sub.priority).toBe(5);
    expect(sub.enabled).toBe(true);
  });

  it('rejects duplicate subscription', () => {
    const { display, kanban } = setupDisplayAndKanban();
    createSubscription({ displayId: display.id, kanbanId: kanban.id });

    expect(() => createSubscription({ displayId: display.id, kanbanId: kanban.id })).toThrow(
      'Subscription already exists',
    );
  });

  it('rejects subscription with non-existent display', () => {
    const kanban = createKanban({ name: 'K', content: '' });
    expect(() =>
      createSubscription({ displayId: 'nonexistent', kanbanId: kanban.id }),
    ).toThrow('Display not found');
  });

  it('rejects subscription with non-existent kanban', () => {
    const { display } = setupDisplayAndKanban();
    expect(() =>
      createSubscription({ displayId: display.id, kanbanId: 'nonexistent' }),
    ).toThrow('Kanban not found');
  });

  it('updates subscription mode and priority', () => {
    const { display, kanban } = setupDisplayAndKanban();
    const sub = createSubscription({ displayId: display.id, kanbanId: kanban.id, mode: 'pinned' });

    const updated = updateSubscription(sub.id, { mode: 'rotation', priority: 10 });
    expect(updated.mode).toBe('rotation');
    expect(updated.priority).toBe(10);
  });

  it('disables a subscription', () => {
    const { display, kanban } = setupDisplayAndKanban();
    const sub = createSubscription({ displayId: display.id, kanbanId: kanban.id });

    const updated = updateSubscription(sub.id, { enabled: false });
    expect(updated.enabled).toBe(false);
  });

  it('deletes a subscription', () => {
    const { display, kanban } = setupDisplayAndKanban();
    const sub = createSubscription({ displayId: display.id, kanbanId: kanban.id });

    deleteSubscription(sub.id);
    expect(store.subscriptions.getById(sub.id)).toBeUndefined();
  });

  it('lists subscriptions by display', () => {
    const { display } = setupDisplayAndKanban();
    const kb1 = createKanban({ name: 'KB1', content: '' });
    const kb2 = createKanban({ name: 'KB2', content: '' });

    createSubscription({ displayId: display.id, kanbanId: kb1.id });
    createSubscription({ displayId: display.id, kanbanId: kb2.id });

    const subs = listSubscriptionsByDisplay(display.id);
    expect(subs).toHaveLength(2);
  });

  it('lists subscriptions by kanban', () => {
    const { kanban } = setupDisplayAndKanban();
    const { client: c2 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display 2',
    });
    const display2 = store.displays.findByClientId(c2.id)!;

    createSubscription({ displayId: setupDisplayAndKanban().display.id, kanbanId: kanban.id });
    createSubscription({ displayId: display2.id, kanbanId: kanban.id });

    const subs = listSubscriptionsByKanban(kanban.id);
    expect(subs).toHaveLength(2);
  });
});

describe('Subscription-based routing', () => {
  it('resolves target displays from subscriptions', () => {
    const { client: c1 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display A',
    });
    const { client: c2 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display B',
    });
    const d1 = store.displays.findByClientId(c1.id)!;
    const d2 = store.displays.findByClientId(c2.id)!;
    const kanban = createKanban({ name: 'Shared KB', content: 'Content' });

    createSubscription({ displayId: d1.id, kanbanId: kanban.id, priority: 1 });
    createSubscription({ displayId: d2.id, kanbanId: kanban.id, priority: 2 });

    const targets = resolveTargetDisplays(kanban.id);
    expect(targets).toHaveLength(2);
    // Higher priority first
    expect(targets[0]).toBe(d2.id);
    expect(targets[1]).toBe(d1.id);
  });

  it('excludes disabled subscriptions from routing', () => {
    const { client: c1 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display A',
    });
    const { client: c2 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display B',
    });
    const d1 = store.displays.findByClientId(c1.id)!;
    const d2 = store.displays.findByClientId(c2.id)!;
    const kanban = createKanban({ name: 'Shared KB', content: 'Content' });

    createSubscription({ displayId: d1.id, kanbanId: kanban.id });
    const sub2 = createSubscription({ displayId: d2.id, kanbanId: kanban.id });
    updateSubscription(sub2.id, { enabled: false });

    const targets = resolveTargetDisplays(kanban.id);
    expect(targets).toHaveLength(1);
    expect(targets[0]).toBe(d1.id);
  });

  it('returns empty array when no subscriptions exist', () => {
    const kanban = createKanban({ name: 'Unsubscribed KB', content: '' });
    const targets = resolveTargetDisplays(kanban.id);
    expect(targets).toHaveLength(0);
  });

  it('pushes to multiple displays via subscriptions', () => {
    const { client: c1 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display A',
    });
    const { client: c2 } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Display B',
    });
    const d1 = store.displays.findByClientId(c1.id)!;
    const d2 = store.displays.findByClientId(c2.id)!;
    const kanban = createKanban({ name: 'Multi Push', content: '## Hello' });

    createSubscription({ displayId: d1.id, kanbanId: kanban.id });
    createSubscription({ displayId: d2.id, kanbanId: kanban.id });

    const targets = resolveTargetDisplays(kanban.id);
    expect(targets).toHaveLength(2);

    // Create deliveries for each target
    const deliveries = targets.map((displayId) => {
      const delivery = createDelivery({
        kanbanId: kanban.id,
        displayId,
        clientId: c1.id,
      });
      return startDelivery(delivery.id);
    });

    expect(deliveries).toHaveLength(2);
    expect(deliveries[0].status).toBe('delivering');
    expect(deliveries[1].status).toBe('delivering');
    expect(deliveries[0].displayId).not.toBe(deliveries[1].displayId);
  });
});

describe('Subscription events', () => {
  it('emits subscription.created event', () => {
    const events: string[] = [];
    eventBus.subscribe('*', (e) => events.push(e.type));

    const { display, kanban } = (() => {
      const { client } = registerDisplayClient({
        pairingToken: 'sideloom-dev-pair',
        deviceName: 'Event Display',
      });
      const display = store.displays.findByClientId(client.id)!;
      const kanban = createKanban({ name: 'Event KB', content: '' });
      return { display, kanban };
    })();

    createSubscription({ displayId: display.id, kanbanId: kanban.id });
    expect(events).toContain('subscription.created');
  });

  it('emits subscription.updated event', () => {
    const events: string[] = [];
    eventBus.subscribe('*', (e) => events.push(e.type));

    const { client } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Event Display',
    });
    const display = store.displays.findByClientId(client.id)!;
    const kanban = createKanban({ name: 'Event KB', content: '' });
    const sub = createSubscription({ displayId: display.id, kanbanId: kanban.id });

    updateSubscription(sub.id, { mode: 'rotation' });
    expect(events).toContain('subscription.updated');
  });

  it('emits subscription.deleted event', () => {
    const events: string[] = [];
    eventBus.subscribe('*', (e) => events.push(e.type));

    const { client } = registerDisplayClient({
      pairingToken: 'sideloom-dev-pair',
      deviceName: 'Event Display',
    });
    const display = store.displays.findByClientId(client.id)!;
    const kanban = createKanban({ name: 'Event KB', content: '' });
    const sub = createSubscription({ displayId: display.id, kanbanId: kanban.id });

    deleteSubscription(sub.id);
    expect(events).toContain('subscription.deleted');
  });
});
