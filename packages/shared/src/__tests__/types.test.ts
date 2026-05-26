import { describe, it, expect } from 'vitest';
import type {
  SideloomClient,
  Display,
  Kanban,
  DisplaySubscription,
  Delivery,
  DisplayRuntimeState,
} from '../index.js';

describe('SideloomClient', () => {
  it('accepts valid client JSON', () => {
    const client: SideloomClient = {
      id: 'client_1',
      name: 'Obsidian on MacBook',
      kind: 'obsidian',
      role: 'producer',
      capabilities: ['content.markdown', 'kanban.push'],
      token: '<bearer>',
      status: 'online',
      lastSeenAt: '2026-05-25T08:00:00.000Z',
      createdAt: '2026-05-25T08:00:00.000Z',
    };
    expect(client.role).toBe('producer');
    expect(client.kind).toBe('obsidian');
  });

  it('accepts display role client', () => {
    const client: SideloomClient = {
      id: 'display_living_room',
      name: 'Living Room Display',
      kind: 'mobile',
      role: 'display',
      capabilities: ['render.markdown', 'interaction.ack'],
      token: '<bearer>',
      status: 'online',
      lastSeenAt: '2026-05-25T08:00:00.000Z',
      createdAt: '2026-05-25T08:00:00.000Z',
    };
    expect(client.role).toBe('display');
  });
});

describe('Display', () => {
  it('accepts valid display JSON', () => {
    const display: Display = {
      id: 'disp_1',
      clientId: 'client_1',
      name: '客厅显示器',
      status: 'online',
      capabilities: ['render.markdown'],
      currentKanbanId: 'kb_today',
      lastSeenAt: '2026-05-25T08:00:00.000Z',
      lastAckAt: '2026-05-25T08:05:00.000Z',
    };
    expect(display.clientId).toBe('client_1');
    expect(display.currentKanbanId).toBe('kb_today');
  });

  it('allows optional fields to be omitted', () => {
    const display: Display = {
      id: 'disp_2',
      clientId: 'client_2',
      name: '桌面屏',
      status: 'offline',
      capabilities: [],
      lastSeenAt: '2026-05-25T08:00:00.000Z',
    };
    expect(display.currentKanbanId).toBeUndefined();
    expect(display.lastAckAt).toBeUndefined();
  });
});

describe('DisplayRuntimeState', () => {
  it('accepts valid runtime state JSON', () => {
    const state: DisplayRuntimeState = {
      displayId: 'disp_1',
      currentKanbanId: 'kb_today',
      cachedKanbanSnapshots: [
        { kanbanId: 'kb_today', version: 3, contentSnapshot: '## 今日重点' },
      ],
    };
    expect(state.cachedKanbanSnapshots).toHaveLength(1);
  });
});

describe('Kanban', () => {
  it('accepts valid kanban JSON', () => {
    const kanban: Kanban = {
      id: 'kb_today',
      name: '今日待办',
      type: 'task',
      content: '## 今日重点\n- 完成 MVP 联调',
      config: {},
      status: 'active',
      version: 1,
      createdAt: '2026-05-25T08:00:00.000Z',
      updatedAt: '2026-05-25T08:00:00.000Z',
    };
    expect(kanban.type).toBe('task');
    expect(kanban.version).toBe(1);
  });
});

describe('DisplaySubscription', () => {
  it('accepts valid subscription JSON', () => {
    const sub: DisplaySubscription = {
      id: 'sub_1',
      displayId: 'disp_1',
      kanbanId: 'kb_today',
      mode: 'pinned',
      priority: 1,
      enabled: true,
      lastDeliveredVersion: 3,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(sub.mode).toBe('pinned');
    expect(sub.enabled).toBe(true);
    expect(sub.lastDeliveredVersion).toBe(3);
  });

  it('allows optional lastDeliveredVersion', () => {
    const sub: DisplaySubscription = {
      id: 'sub_2',
      displayId: 'disp_1',
      kanbanId: 'kb_weather',
      mode: 'rotation',
      priority: 2,
      enabled: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(sub.lastDeliveredVersion).toBeUndefined();
  });
});

describe('Delivery', () => {
  it('accepts valid delivery JSON', () => {
    const delivery: Delivery = {
      id: 'del_1',
      kanbanId: 'kb_today',
      displayId: 'disp_1',
      kanbanVersion: 3,
      contentSnapshot: '## 今日重点',
      status: 'delivered',
      clientId: 'client_obsidian',
      correlationId: 'corr_1',
      createdAt: '2026-05-25T08:00:00.000Z',
      deliveredAt: '2026-05-25T08:00:05.000Z',
    };
    expect(delivery.clientId).toBe('client_obsidian');
    expect(delivery.createdAt).toBeDefined();
  });

  it('allows optional fields', () => {
    const delivery: Delivery = {
      id: 'del_2',
      kanbanId: 'kb_today',
      displayId: 'disp_1',
      kanbanVersion: 1,
      contentSnapshot: '',
      status: 'pending',
      createdAt: '2026-05-25T08:00:00.000Z',
    };
    expect(delivery.clientId).toBeUndefined();
    expect(delivery.deliveredAt).toBeUndefined();
  });

  it('accepts delivering status', () => {
    const delivery: Delivery = {
      id: 'del_3',
      kanbanId: 'kb_today',
      displayId: 'disp_1',
      kanbanVersion: 1,
      contentSnapshot: '',
      status: 'delivering',
      createdAt: '2026-05-25T08:00:00.000Z',
    };
    expect(delivery.status).toBe('delivering');
  });

  it('accepts failed status', () => {
    const delivery: Delivery = {
      id: 'del_4',
      kanbanId: 'kb_today',
      displayId: 'disp_1',
      kanbanVersion: 1,
      contentSnapshot: '',
      status: 'failed',
      createdAt: '2026-05-25T08:00:00.000Z',
      failedAt: '2026-05-25T08:00:10.000Z',
    };
    expect(delivery.status).toBe('failed');
    expect(delivery.failedAt).toBeDefined();
  });
});
