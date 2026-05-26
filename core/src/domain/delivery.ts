import { randomUUID } from 'node:crypto';
import type { Delivery } from '@sideloom/shared';
import { DomainEvent } from '@sideloom/shared';
import { eventBus } from '../infra/event-bus.js';
import { store } from '../infra/store.js';
import { createDomainEvent } from './events.js';
import { getKanban } from './kanban.js';

export function createDelivery(input: {
  kanbanId: string;
  displayId: string;
  clientId: string;
  correlationId?: string;
}): Delivery {
  const kanban = getKanban(input.kanbanId);
  if (!kanban) {
    throw Object.assign(new Error('Kanban not found'), { code: 'KANBAN_NOT_FOUND' });
  }

  const now = new Date().toISOString();
  const delivery: Delivery = {
    id: randomUUID(),
    kanbanId: input.kanbanId,
    displayId: input.displayId,
    clientId: input.clientId,
    status: 'pending',
    kanbanVersion: kanban.version,
    contentSnapshot: kanban.content,
    correlationId: input.correlationId,
    createdAt: now,
  };

  store.deliveries.create(delivery);

  eventBus.publish(
    createDomainEvent(DomainEvent.KANBAN_PUSH_REQUESTED, {
      deliveryId: delivery.id,
      kanbanId: input.kanbanId,
      displayId: input.displayId,
    }, { correlationId: input.correlationId }),
  );

  return delivery;
}

export function startDelivery(deliveryId: string): Delivery {
  const delivery = store.deliveries.getById(deliveryId);
  if (!delivery) {
    throw Object.assign(new Error('Delivery not found'), { code: 'DELIVERY_NOT_FOUND' });
  }
  if (delivery.status !== 'pending') {
    throw Object.assign(new Error(`Cannot start delivery in status: ${delivery.status}`), { code: 'INVALID_STATE' });
  }

  const updated: Delivery = {
    ...delivery,
    status: 'delivering',
  };
  store.deliveries.update(deliveryId, updated);

  const existing = store.snapshots.listByDisplayAndKanban(delivery.displayId, delivery.kanbanId);
  const seq = (existing.length > 0 ? existing[existing.length - 1].sequence : 0) + 1;
  store.snapshots.save(delivery.displayId, delivery.kanbanId, delivery.contentSnapshot, seq);

  eventBus.publish(
    createDomainEvent(DomainEvent.DELIVERY_STARTED, {
      deliveryId,
    }, { correlationId: delivery.correlationId }),
  );

  return updated;
}

export function markDeliveryDelivered(deliveryId: string): Delivery {
  const delivery = store.deliveries.getById(deliveryId);
  if (!delivery) {
    throw Object.assign(new Error('Delivery not found'), { code: 'DELIVERY_NOT_FOUND' });
  }
  const updated: Delivery = {
    ...delivery,
    status: 'delivered',
    deliveredAt: new Date().toISOString(),
  };
  store.deliveries.update(deliveryId, updated);
  eventBus.publish(
    createDomainEvent(DomainEvent.DELIVERY_SUCCEEDED, { deliveryId }),
  );
  return updated;
}

export function markDeliveryFailed(deliveryId: string): Delivery {
  const delivery = store.deliveries.getById(deliveryId);
  if (!delivery) {
    throw Object.assign(new Error('Delivery not found'), { code: 'DELIVERY_NOT_FOUND' });
  }
  const updated: Delivery = {
    ...delivery,
    status: 'failed',
    failedAt: new Date().toISOString(),
  };
  store.deliveries.update(deliveryId, updated);
  eventBus.publish(
    createDomainEvent(DomainEvent.DELIVERY_FAILED, { deliveryId }),
  );
  return updated;
}

export function getDelivery(id: string): Delivery | undefined {
  return store.deliveries.getById(id);
}