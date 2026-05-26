import { describe, it, expect, beforeEach } from 'vitest';
import { createKanban, updateKanban, deleteKanban, getKanban, listKanbans } from '../domain/kanban.js';
import { createMemoryStores, setStore } from '../infra/store.js';
import { eventBus } from '../infra/event-bus.js';
import { DomainEvent, type SideloomEvent } from '@sideloom/shared';

describe('Kanban CRUD', () => {
  beforeEach(() => {
    setStore(createMemoryStores());
  });

  it('creates a kanban with version 1 and status active', () => {
    const events: SideloomEvent[] = [];
    eventBus.subscribe(DomainEvent.KANBAN_CREATED, (e) => events.push(e));

    const kanban = createKanban({ name: 'Test Kanban' });
    expect(kanban.version).toBe(1);
    expect(kanban.status).toBe('active');
    expect(kanban.name).toBe('Test Kanban');
    expect(kanban.createdAt).toBeDefined();
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('kanban.created');
  });

  it('increments version on update', () => {
    const kanban = createKanban({ name: 'Test', content: 'v1' });
    const updated = updateKanban(kanban.id, { content: 'v2' });
    expect(updated.version).toBe(2);
    expect(updated.content).toBe('v2');
  });

  it('manages status transitions', () => {
    const kanban = createKanban({ name: 'Test' });
    expect(kanban.status).toBe('active');

    const paused = updateKanban(kanban.id, { status: 'paused' });
    expect(paused.status).toBe('paused');

    const archived = updateKanban(kanban.id, { status: 'archived' });
    expect(archived.status).toBe('archived');
  });

  it('deletes a kanban and emits event', () => {
    const events: SideloomEvent[] = [];
    eventBus.subscribe(DomainEvent.KANBAN_DELETED, (e) => events.push(e));

    const kanban = createKanban({ name: 'Test' });
    deleteKanban(kanban.id);
    expect(getKanban(kanban.id)).toBeUndefined();
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('kanban.deleted');
  });

  it('lists all kanbans', () => {
    createKanban({ name: 'A' });
    createKanban({ name: 'B' });
    expect(listKanbans()).toHaveLength(2);
  });

  it('throws on update/delete of nonexistent kanban', () => {
    expect(() => updateKanban('nope', { name: 'X' })).toThrow();
    expect(() => deleteKanban('nope')).toThrow();
  });
});