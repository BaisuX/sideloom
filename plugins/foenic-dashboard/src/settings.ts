import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import type { FoenicDashboardSettings, AutoArchiveSettings } from './types';
import { DEFAULT_SETTINGS } from './settings-defaults';
import type FoenicDashboardPlugin from './main';

export { DEFAULT_SETTINGS };

function settingsV1ToV2(legacy: Partial<AutoArchiveSettings>, loaded: Partial<FoenicDashboardSettings>): FoenicDashboardSettings {
  if (loaded.autoArchive && loaded.gateway) return loaded as FoenicDashboardSettings;

  return {
    autoArchive: {
      ...DEFAULT_SETTINGS.autoArchive,
      ...(legacy.enabled !== undefined ? legacy : {}),
      ...(loaded.autoArchive || {}),
    },
    gateway: {
      ...DEFAULT_SETTINGS.gateway,
      ...(loaded.gateway || {}),
      enabled: loaded.gateway?.enabled ?? DEFAULT_SETTINGS.gateway.enabled,
    },
    lastGatewayPush: loaded.lastGatewayPush,
  };
}

export class FoenicDashboardSettingTab extends PluginSettingTab {
  plugin: FoenicDashboardPlugin;

  constructor(app: App, plugin: FoenicDashboardPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.classList.add('glad-task-board');

    this.renderAutoArchiveSection(containerEl);
    this.renderGatewaySection(containerEl);
    this.renderDataLocationSection(containerEl);
    this.renderForkSection(containerEl);
    this.renderStatusSection(containerEl);
  }

  // ---- Helpers ----

  private getSettings() { return this.plugin.settings; }
  private async save() { await this.plugin.saveSettings(); }

  private renderAutoArchiveSection(containerEl: HTMLElement): void {
    containerEl.createEl('h2', { text: '自动归档' });

    new Setting(containerEl)
      .setName('每日自动归档当前看板')
      .setDesc('到点若 Obsidian 在运行则写入 archives/，不清空当前板。同日多次手动归档会加时间后缀。')
      .addToggle(toggle => toggle
        .setValue(this.getSettings().autoArchive.enabled)
        .onChange(async (value) => {
          this.getSettings().autoArchive.enabled = value;
          await this.save();
        }));

    new Setting(containerEl)
      .setName('归档时刻')
      .addText(text => text
        .setValue(this.getSettings().autoArchive.time)
        .onChange(async (value) => {
          this.getSettings().autoArchive.time = value;
          await this.save();
        }));
  }

  private renderGatewaySection(containerEl: HTMLElement): void {
    const { gateway, lastGatewayPush } = this.getSettings();
    const gwContainer = containerEl.createDiv();

    gwContainer.createEl('h2', { text: 'Sideloom Gateway' });

    // 启用开关
    new Setting(gwContainer)
      .setName('启用 Gateway 推送')
      .setDesc('开启后，可通过命令面板手动推送看板到 Sideloom。默认关闭以保护隐私。')
      .addToggle(toggle => toggle
        .setValue(gateway.enabled)
        .onChange(async (value) => {
          gateway.enabled = value;
          await this.save();
          this.display();
        }));

    // 以下设置仅在启用时可见
    if (!gateway.enabled) {
      gwContainer.createEl('p', { cls: 'help', text: '开启后显示 Gateway 连接与推送配置。' });
      return;
    }

    // baseUrl
    new Setting(gwContainer)
      .setName('Gateway 地址')
      .setDesc('Sideloom Core 的 HTTP 地址，如 http://127.0.0.1:3000')
      .addText(text => text
        .setPlaceholder('http://127.0.0.1:3000')
        .setValue(gateway.baseUrl)
        .onChange(async (value) => {
          gateway.baseUrl = value;
          await this.save();
        }));

    // apiToken（密码输入）
    new Setting(gwContainer)
      .setName('API Token')
      .setDesc('Producer 或 API Token。令牌以明文存储在插件数据中，请注意备份安全。')
      .addText(text => {
        text.setPlaceholder('输入 token...')
          .setValue(gateway.apiToken)
          .onChange(async (value) => {
            gateway.apiToken = value;
            await this.save();
          });
        text.inputEl.type = 'password';
        return text;
      });

    // deviceId
    new Setting(gwContainer)
      .setName('目标设备 ID (可选)')
      .setDesc('指定推送的目标 Display 设备 ID。留空则由 Core 根据订阅自动路由。')
      .addText(text => text
        .setPlaceholder('device-uuid')
        .setValue(gateway.deviceId ?? '')
        .onChange(async (value) => {
          gateway.deviceId = value || undefined;
          await this.save();
        }));

    // pushMode
    new Setting(gwContainer)
      .setName('推送模式')
      .setDesc('quick-push：临时内容推送 | update-kanban：更新已有看板（需配置 kanbanId）')
      .addDropdown(dropdown => dropdown
        .addOption('quick-push', '快速推送 (quick-push)')
        .addOption('update-kanban', '更新看板 (update-kanban)')
        .setValue(gateway.pushMode)
        .onChange(async (value) => {
          gateway.pushMode = value as 'quick-push' | 'update-kanban';
          await this.save();
        }));

    // 操作按钮
    this.renderGatewayActions(gwContainer);
    this.renderGatewayStatus(gwContainer, lastGatewayPush);
  }

  private renderGatewayActions(containerEl: HTMLElement): void {
    const actionsDiv = containerEl.createDiv({ cls: 'gateway-actions' });

    // 注册 Producer 按钮
    const registerBtn = actionsDiv.createEl('button', {
      cls: 'btn btn-primary',
      text: '注册为 Producer',
    });
    registerBtn.addEventListener('click', async () => {
      const result = await this.plugin.registerProducer();
      if (result) {
        this.getSettings().gateway.apiToken = result.token;
        await this.save();
        this.display();
      }
    });

    // 测试连接按钮
    const testBtn = actionsDiv.createEl('button', {
      cls: 'btn btn-secondary',
      text: '测试连接',
    });
    testBtn.addEventListener('click', async () => {
      await this.plugin.testGatewayConnection();
    });
  }

  private renderGatewayStatus(containerEl: HTMLElement, last?: { at: string; deliveryId?: string; pushRecordId?: string; correlationId: string }): void {
    if (!last) {
      containerEl.createEl('p', { cls: 'meta', text: '尚未推送过。使用命令面板「推送当前看板到 Sideloom」发起首次推送。' });
      return;
    }

    const statusDiv = containerEl.createDiv({ cls: 'gateway-status' });
    statusDiv.createEl('p', { cls: 'meta', text: `上次推送：${new Date(last.at).toLocaleString()}` });
    if (last.pushRecordId) {
      statusDiv.createEl('p', { cls: 'meta', text: `Push Record ID：${last.pushRecordId}` });
    }
    if (last.deliveryId) {
      statusDiv.createEl('p', { cls: 'meta', text: `Delivery ID：${last.deliveryId}` });
    }
    statusDiv.createEl('p', { cls: 'meta', text: `Correlation ID：${last.correlationId}` });
  }

  private renderDataLocationSection(containerEl: HTMLElement): void {
    containerEl.createEl('h2', { text: '数据位置' });
    containerEl.createEl('p', {
      cls: 'help',
      text: '默认存储在 vault 内插件目录，与 dailynote / PARA 笔记分离。若 .gitignore 忽略了 plugins，请单独备份 data/。',
    });
    containerEl.createEl('p', {
      cls: 'meta',
      text: '真源：board.json · 归档：archives/',
    });
  }

  private renderForkSection(containerEl: HTMLElement): void {
    containerEl.createEl('h2', { text: 'Fork 状态说明' });
    containerEl.createEl('p', {
      cls: 'help',
      text: 'Fork 表示从当前行动拆出的分支任务。原行可保留 Fork 标记，便于与「废弃」「已完成」区分。',
    });
  }

  private renderStatusSection(containerEl: HTMLElement): void {
    containerEl.createEl('h2', { text: '状态下拉顺序' });
    containerEl.createEl('p', {
      cls: 'meta',
      text: '空 → 执行中 → 已暂停 → 已完成 → Fork → 废弃',
    });
    containerEl.createEl('p', {
      cls: 'help',
      text: '状态色仅作用于「状态」单元格，MVP 不做整行染色。',
    });
  }
}

export { settingsV1ToV2 };