import { randomUUID } from 'node:crypto';
import type { DisplaySubscription, SubscriptionMode } from '@sideloom/shared';
import { DomainEvent } from '@sideloom/shared';
import { eventBus } from '../infra/event-bus.js';
import { store } from '../infra/store.js';
import { createDomainEvent } from './events.js';

export function createSubscription(input: {
  displayId: string;
  kanbanId: string;
  mode?: SubscriptionMode;
  priority?: number;
}): DisplaySubscription {
  if (!store.displays.getById(input.displayId)) {
    throw Object.assign(new Error('Display not found'), { code: 'DISPLAY_NOT_FOUND' });
  }
  if (!store.kanbans.getById(input.kanbanId)) {
    throw Object.assign(new Error('Kanban not found'), { code: 'KANBAN_NOT_FOUND' });
  }

  const existing = store.subscriptions.findByDisplayAndKanban(input.displayId, input.kanbanId);
  if (existing) {
    throw Object.assign(new Error('Subscription already exists'), { code: 'SUBSCRIPTION_EXISTS' });
  }

  const now = new Date().toISOString();
  const sub: DisplaySubscription = {
    id: randomUUID(),
    displayId: input.displayId,
    kanbanId: input.kanbanId,
    mode: input.mode ?? 'pinned',
    priority: input.priority ?? 0,
    enabled: true,
    createdAt: now,
    updatedAt: now,
  };

  store.subscriptions.create(sub);
  eventBus.publish(
    createDomainEvent(DomainEvent.SUBSCRIPTION_CREATED, {
      subscriptionId: sub.id,
      displayId: sub.displayId,
      kanbanId: sub.kanbanId,
      mode: sub.mode,
    }),
  );

  return sub;
}

export function updateSubscription(
  id: string,
  patch: Partial<Pick<DisplaySubscription, 'mode' | 'priority' | 'enabled'>>,
): DisplaySubscription {
  const existing = store.subscriptions.getById(id);
  if (!existing) {
    throw Object.assign(new Error('Subscription not found'), { code: 'SUBSCRIPTION_NOT_FOUND' });
  }

  const updated: DisplaySubscription = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  store.subscriptions.update(id, updated);
  eventBus.publish(
    createDomainEvent(DomainEvent.SUBSCRIPTION_UPDATED, {
      subscriptionId: id,
      displayId: updated.displayId,
      kanbanId: updated.kanbanId,
    }),
  );

  return updated;
}

export function deleteSubscription(id: string): void {
  const existing = store.subscriptions.getById(id);
  if (!existing) {
    throw Object.assign(new Error('Subscription not found'), { code: 'SUBSCRIPTION_NOT_FOUND' });
  }

  store.subscriptions.delete(id);
  eventBus.publish(
    createDomainEvent(DomainEvent.SUBSCRIPTION_DELETED, {
      subscriptionId: id,
      displayId: existing.displayId,
      kanbanId: existing.kanbanId,
    }),
  );
}

export function getSubscription(id: string): DisplaySubscription | undefined {
  return store.subscriptions.getById(id);
}

export function listSubscriptionsByDisplay(displayId: string): DisplaySubscription[] {
  return store.subscriptions.listByDisplay(displayId);
}

export function listSubscriptionsByKanban(kanbanId: string): DisplaySubscription[] {
  return store.subscriptions.listByKanban(kanbanId);
}

/**
 * 根据 Subscription 路由推送目标 Display 列表。
 * 返回按 priority 降序排列的 enabled 订阅对应的 displayId 列表。
 */
export function resolveTargetDisplays(kanbanId: string): string[] {
  const subs = store.subscriptions.listByKanban(kanbanId);
  return subs
    .filter((s) => s.enabled)
    .sort((a, b) => b.priority - a.priority)
    .map((s) => s.displayId);
}
