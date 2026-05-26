import { randomUUID } from 'node:crypto';
import type { Kanban, KanbanStatus, KanbanType } from '@sideloom/shared';
import { DomainEvent } from '@sideloom/shared';
import { eventBus } from '../infra/event-bus.js';
import { store } from '../infra/store.js';
import { createDomainEvent } from './events.js';

export function createKanban(input: {
  name: string;
  type?: KanbanType;
  content?: string;
  config?: Record<string, unknown>;
}): Kanban {
  const now = new Date().toISOString();
  const kanban: Kanban = {
    id: randomUUID(),
    name: input.name,
    type: input.type ?? 'custom',
    content: input.content ?? '',
    config: input.config ?? {},
    status: 'active',
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  store.kanbans.set(kanban.id, kanban);
  eventBus.publish(createDomainEvent(DomainEvent.KANBAN_CREATED, { kanbanId: kanban.id }));
  return kanban;
}

export function updateKanban(
  id: string,
  patch: Partial<Pick<Kanban, 'name' | 'content' | 'config' | 'status' | 'type'>>,
): Kanban {
  const existing = store.kanbans.get(id);
  if (!existing) {
    throw Object.assign(new Error('Kanban not found'), { code: 'KANBAN_NOT_FOUND' });
  }
  const updated: Kanban = {
    ...existing,
    ...patch,
    version: existing.version + 1,
    updatedAt: new Date().toISOString(),
  };
  store.kanbans.set(id, updated);
  eventBus.publish(createDomainEvent(DomainEvent.KANBAN_UPDATED, { kanbanId: id, version: updated.version }));
  return updated;
}

export function deleteKanban(id: string): void {
  if (!store.kanbans.delete(id)) {
    throw Object.assign(new Error('Kanban not found'), { code: 'KANBAN_NOT_FOUND' });
  }
  eventBus.publish(createDomainEvent(DomainEvent.KANBAN_DELETED, { kanbanId: id }));
}

export function getKanban(id: string): Kanban | undefined {
  return store.kanbans.get(id);
}

export function listKanbans(): Kanban[] {
  return [...store.kanbans.values()];
}

export function findDisplayIdForClient(clientId: string): string | undefined {
  for (const [displayId, display] of store.displays) {
    if (display.clientId === clientId) return displayId;
  }
  return undefined;
}

export function resolveTargetDisplayId(deviceId?: string, clientId?: string): string | undefined {
  if (deviceId && store.displays.has(deviceId)) return deviceId;
  if (clientId) return findDisplayIdForClient(clientId);
  const first = store.displays.values().next().value;
  return first?.id;
}
