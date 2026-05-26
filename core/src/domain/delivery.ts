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

  const delivery: Delivery = {
    id: randomUUID(),
    kanbanId: input.kanbanId,
    displayId: input.displayId,
    clientId: input.clientId,
    status: 'pending',
    kanbanVersion: kanban.version,
    contentSnapshot: kanban.content,
    correlationId: input.correlationId,
    createdAt: new Date().toISOString(),
  };

  store.deliveries.set(delivery.id, delivery);
  const seq = (store.snapshots.get(input.displayId)?.sequence ?? 0) + 1;
  store.snapshots.set(input.displayId, {
    kanbanId: input.kanbanId,
    content: kanban.content,
    sequence: seq,
  });

  eventBus.publish(
    createDomainEvent(DomainEvent.KANBAN_PUSH_REQUESTED, {
      deliveryId: delivery.id,
      kanbanId: input.kanbanId,
      displayId: input.displayId,
    }, { correlationId: input.correlationId }),
  );
  eventBus.publish(
    createDomainEvent(DomainEvent.DELIVERY_STARTED, {
      deliveryId: delivery.id,
    }, { correlationId: input.correlationId }),
  );

  return delivery;
}

export function markDeliveryDelivered(deliveryId: string): Delivery {
  const delivery = store.deliveries.get(deliveryId);
  if (!delivery) {
    throw Object.assign(new Error('Delivery not found'), { code: 'DELIVERY_NOT_FOUND' });
  }
  const updated: Delivery = {
    ...delivery,
    status: 'delivered',
    deliveredAt: new Date().toISOString(),
  };
  store.deliveries.set(deliveryId, updated);
  eventBus.publish(
    createDomainEvent(DomainEvent.DELIVERY_SUCCEEDED, { deliveryId }),
  );
  return updated;
}

export function getDelivery(id: string): Delivery | undefined {
  return store.deliveries.get(id);
}
