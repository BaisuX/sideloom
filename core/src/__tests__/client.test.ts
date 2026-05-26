import { describe, it, expect, beforeEach } from 'vitest';
import { registerDisplayClient, registerApiClient, getClientByToken, validatePairingToken } from '../domain/client.js';
import { createMemoryStores, setStore } from '../infra/store.js';
import { eventBus } from '../infra/event-bus.js';
import { DomainEvent, type SideloomEvent } from '@sideloom/shared';

describe('Client registration and auth', () => {
  beforeEach(() => {
    setStore(createMemoryStores());
  });

  describe('Display pairing', () => {
    it('registers display client with valid pairing token', () => {
      const events: SideloomEvent[] = [];
      eventBus.subscribe(DomainEvent.CLIENT_REGISTERED, (e) => events.push(e));

      const result = registerDisplayClient({
        pairingToken: 'sideloom-dev-pair',
        deviceName: 'Living Room',
      });

      expect(result.client.role).toBe('display');
      expect(result.client.token).toMatch(/^sl_/);
      expect(result.displayId).toBeDefined();
      expect(events).toHaveLength(1);
      expect(events[0].payload.role).toBe('display');
    });

    it('rejects invalid pairing token', () => {
      expect(() =>
        registerDisplayClient({ pairingToken: 'bad-token', deviceName: 'Test' }),
      ).toThrow(/invalid/i);
    });

    it('stores token mapping for auth lookup', () => {
      const { client } = registerDisplayClient({
        pairingToken: 'sideloom-dev-pair',
        deviceName: 'Test',
      });
      expect(getClientByToken(client.token)?.id).toBe(client.id);
    });
  });

  describe('API client registration', () => {
    it('registers a producer client', () => {
      const events: SideloomEvent[] = [];
      eventBus.subscribe(DomainEvent.CLIENT_REGISTERED, (e) => events.push(e));
      eventBus.subscribe(DomainEvent.CLIENT_AUTHENTICATED, (e) => events.push(e));

      const client = registerApiClient({ name: 'Obsidian Plugin', role: 'producer' });
      expect(client.role).toBe('producer');
      expect(client.kind).toBe('sdk');
      expect(client.token).toMatch(/^sl_/);
      expect(events.map((e) => e.type)).toContain('client.registered');
      expect(events.map((e) => e.type)).toContain('client.authenticated');
    });

    it('registers a controller client', () => {
      const client = registerApiClient({ name: 'Web Dashboard', role: 'controller' });
      expect(client.role).toBe('controller');
      expect(client.kind).toBe('web');
    });

    it('accepts custom API token', () => {
      const client = registerApiClient({ name: 'CLI', role: 'producer', apiToken: 'my-custom-token' });
      expect(client.token).toBe('my-custom-token');
      expect(getClientByToken('my-custom-token')?.id).toBe(client.id);
    });
  });

  describe('Token validation', () => {
    it('validates dev pairing token', () => {
      expect(validatePairingToken('sideloom-dev-pair')).toBe(true);
      expect(validatePairingToken('wrong')).toBe(false);
    });

    it('returns undefined for unknown tokens', () => {
      expect(getClientByToken('nonexistent')).toBeUndefined();
      expect(getClientByToken(undefined)).toBeUndefined();
    });
  });
});