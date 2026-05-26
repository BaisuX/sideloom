import { describe, it, expect } from 'vitest';
import {
  DomainEvent,
  type DomainEventType,
  TRANSPORT_EVENT_MAP,
  WsTransportEvent,
} from '../index.js';

describe('DomainEvent constants', () => {
  it('covers client.* events', () => {
    expect(DomainEvent.CLIENT_REGISTERED).toBe('client.registered');
    expect(DomainEvent.CLIENT_CONNECTED).toBe('client.connected');
    expect(DomainEvent.CLIENT_DISCONNECTED).toBe('client.disconnected');
    expect(DomainEvent.CLIENT_AUTHENTICATED).toBe('client.authenticated');
  });

  it('covers device.* events', () => {
    expect(DomainEvent.DEVICE_PAIR_REQUESTED).toBe('device.pair.requested');
    expect(DomainEvent.DEVICE_PAIRED).toBe('device.paired');
    expect(DomainEvent.DEVICE_CONNECTED).toBe('device.connected');
    expect(DomainEvent.DEVICE_DISCONNECTED).toBe('device.disconnected');
    expect(DomainEvent.DEVICE_REVOKED).toBe('device.revoked');
    expect(DomainEvent.DEVICE_AUTH_FAILED).toBe('device.auth.failed');
  });

  it('covers content.* events', () => {
    expect(DomainEvent.CONTENT_SUBMITTED).toBe('content.submitted');
    expect(DomainEvent.CONTENT_NORMALIZED).toBe('content.normalized');
  });

  it('covers kanban.* events', () => {
    expect(DomainEvent.KANBAN_CREATED).toBe('kanban.created');
    expect(DomainEvent.KANBAN_UPDATED).toBe('kanban.updated');
    expect(DomainEvent.KANBAN_DELETED).toBe('kanban.deleted');
    expect(DomainEvent.KANBAN_PUSH_REQUESTED).toBe('kanban.push.requested');
    expect(DomainEvent.KANBAN_PUSH_ACCEPTED).toBe('kanban.push.accepted');
    expect(DomainEvent.KANBAN_PUSH_REJECTED).toBe('kanban.push.rejected');
  });

  it('covers delivery.* events', () => {
    expect(DomainEvent.DELIVERY_STARTED).toBe('delivery.started');
    expect(DomainEvent.DELIVERY_SUCCEEDED).toBe('delivery.succeeded');
    expect(DomainEvent.DELIVERY_FAILED).toBe('delivery.failed');
    expect(DomainEvent.DELIVERY_RETRY_SCHEDULED).toBe('delivery.retry.scheduled');
  });

  it('covers snapshot.* events', () => {
    expect(DomainEvent.SNAPSHOT_SAVED).toBe('snapshot.saved');
    expect(DomainEvent.SNAPSHOT_RESTORED).toBe('snapshot.restored');
  });

  it('covers resource.* events', () => {
    expect(DomainEvent.RESOURCE_CHANGED).toBe('resource.changed');
  });

  it('covers operation.* events', () => {
    expect(DomainEvent.OPERATION_PROGRESSED).toBe('operation.progressed');
    expect(DomainEvent.OPERATION_CANCELLED).toBe('operation.cancelled');
  });

  it('has no plugin:/mobile:/mcp: prefixed events', () => {
    const values = Object.values(DomainEvent);
    for (const v of values) {
      expect(v).not.toMatch(/^(plugin:|mobile:|mcp:)/);
    }
  });

  it('all values are lowercase dot-separated', () => {
    const values = Object.values(DomainEvent);
    for (const v of values) {
      expect(v).toMatch(/^[a-z.]+$/);
    }
  });
});

describe('DomainEventType', () => {
  it('includes all event values', () => {
    const values = Object.values(DomainEvent) as DomainEventType[];
    expect(values.length).toBeGreaterThanOrEqual(20);
  });
});

describe('TRANSPORT_EVENT_MAP', () => {
  it('maps kanban:update to kanban.updated + delivery.started', () => {
    expect(TRANSPORT_EVENT_MAP['kanban:update']).toEqual([
      'kanban.updated',
      'delivery.started',
    ]);
  });

  it('maps kanban:ack to delivery.succeeded (not kanban.acknowledged)', () => {
    expect(TRANSPORT_EVENT_MAP['kanban:ack']).toEqual(['delivery.succeeded']);
  });

  it('maps device:online to device.connected', () => {
    expect(TRANSPORT_EVENT_MAP['device:online']).toEqual(['device.connected']);
  });

  it('maps device:offline to device.disconnected', () => {
    expect(TRANSPORT_EVENT_MAP['device:offline']).toEqual(['device.disconnected']);
  });

  it('maps snapshot:restore to snapshot.restored', () => {
    expect(TRANSPORT_EVENT_MAP['snapshot:restore']).toEqual(['snapshot.restored']);
  });

  it('covers all WsTransportEvent names', () => {
    const wsEvents = Object.values(WsTransportEvent);
    for (const ws of wsEvents) {
      expect(TRANSPORT_EVENT_MAP[ws]).toBeDefined();
    }
  });
});
