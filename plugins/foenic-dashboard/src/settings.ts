import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import type { AutoArchiveSettings } from './types';
import type FoenicDashboardPlugin from './main';

export const DEFAULT_SETTINGS: AutoArchiveSettings = {
  enabled: false,
  time: '23:59',
};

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

    // 自动归档
    containerEl.createEl('h2', { text: '自动归档' });

    new Setting(containerEl)
      .setName('每日自动归档当前看板')
      .setDesc('到点若 Obsidian 在运行则写入 archives/，不清空当前板。同日多次手动归档会加时间后缀。')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.enabled)
        .onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('归档时刻')
      .addText(text => text
        .setValue(this.plugin.settings.time)
        .onChange(async (value) => {
          this.plugin.settings.time = value;
          await this.plugin.saveSettings();
        }));

    // 数据位置
    containerEl.createEl('h2', { text: '数据位置' });
    containerEl.createEl('p', {
      cls: 'help',
      text: '默认存储在 vault 内插件目录，与 dailynote / PARA 笔记分离。若 .gitignore 忽略了 plugins，请单独备份 data/。',
    });
    containerEl.createEl('p', {
      cls: 'meta',
      text: '真源：board.json · 归档：archives/',
    });

    // Fork 状态说明
    containerEl.createEl('h2', { text: 'Fork 状态说明' });
    containerEl.createEl('p', {
      cls: 'help',
      text: 'Fork 表示从当前行动拆出的分支任务。原行可保留 Fork 标记，便于与「废弃」「已完成」区分。',
    });

    // 状态下拉顺序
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
