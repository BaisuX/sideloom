import { describe, it, expect } from 'vitest';
import type { SideloomEvent } from '../index.js';

describe('SideloomEvent envelope', () => {
  it('accepts a full envelope with all fields', () => {
    const evt: SideloomEvent = {
      id: 'evt_01HQXYZ',
      type: 'content.submitted',
      version: 1,
      occurredAt: '2026-05-25T08:00:00.000Z',
      source: {
        type: 'mcp',
        id: 'claude-desktop',
        name: 'Claude Desktop',
      },
      actor: {
        type: 'agent',
        id: 'default',
      },
      correlationId: 'corr_abc123',
      causationId: 'evt_01HPREV',
      target: {
        deviceId: 'dev_living_room',
        kanbanId: 'kb_today',
        pushRecordId: 'del_1',
      },
      payload: {
        format: 'markdown',
        body: '## 今日重点\n- 完成 MVP 联调',
      },
      auth: {
        scopes: ['push', 'read'],
      },
    };
    expect(evt.type).toBe('content.submitted');
    expect(evt.source.type).toBe('mcp');
    expect(evt.auth?.scopes).toContain('push');
  });

  it('accepts minimal envelope with required fields only', () => {
    const evt: SideloomEvent = {
      id: 'evt_minimal',
      type: 'device.connected',
      version: 1,
      occurredAt: '2026-05-25T08:00:00.000Z',
      source: { type: 'mobile' },
      payload: {},
    };
    expect(evt.actor).toBeUndefined();
    expect(evt.correlationId).toBeUndefined();
    expect(evt.target).toBeUndefined();
    expect(evt.auth).toBeUndefined();
  });

  it('supports all source.type values', () => {
    const sourceTypes = [
      'obsidian', 'mcp', 'sdk', 'web', 'cli', 'backend', 'mobile', 'system',
    ] as const;
    for (const st of sourceTypes) {
      const evt: SideloomEvent = {
        id: `evt_${st}`,
        type: 'client.registered',
        version: 1,
        occurredAt: '2026-05-25T08:00:00.000Z',
        source: { type: st },
        payload: {},
      };
      expect(evt.source.type).toBe(st);
    }
  });

  it('supports all actor.type values', () => {
    const actorTypes = ['user', 'agent', 'service'] as const;
    for (const at of actorTypes) {
      const evt: SideloomEvent = {
        id: `evt_${at}`,
        type: 'kanban.created',
        version: 1,
        occurredAt: '2026-05-25T08:00:00.000Z',
        source: { type: 'cli' },
        actor: { type: at },
        payload: {},
      };
      expect(evt.actor?.type).toBe(at);
    }
  });
});
