import { Notice } from 'obsidian';
import type { BoardData, FoenicDashboardSettings, LastGatewayPush } from '../types';
import type { BoardDataManager } from '../board/BoardData';
import { serializeBoardToMarkdown } from './BoardSerializer';
import GatewayClient from './GatewayClient';

export class GatewayService {
  private settings: FoenicDashboardSettings;
  private boardData: BoardDataManager;

  constructor(settings: FoenicDashboardSettings, boardData: BoardDataManager) {
    this.settings = settings;
    this.boardData = boardData;
  }

  updateSettings(settings: FoenicDashboardSettings): void {
    this.settings = settings;
  }

  /** 推送当前看板到 Sideloom Gateway */
  async pushCurrentBoard(): Promise<LastGatewayPush | null> {
    const { gateway } = this.settings;

    if (!gateway.enabled) {
      new Notice('Gateway 推送未启用，请在设置中开启');
      return null;
    }
    if (!gateway.baseUrl || !gateway.apiToken) {
      new Notice('Gateway 配置不完整：缺少 baseUrl 或 apiToken');
      return null;
    }

    const client = new GatewayClient(gateway.baseUrl, gateway.apiToken);

    let data: BoardData;
    try {
      data = await this.boardData.loadBoard();
    } catch (err) {
      new Notice('加载看板数据失败：' + String(err));
      return null;
    }

    const { markdown, correlationId } = serializeBoardToMarkdown(data);

    try {
      const result = await client.pushContent({
        content: markdown,
        deviceId: gateway.deviceId,
        correlationId,
        name: `Foenic Dashboard - ${data.boardDate}`,
        format: 'markdown',
      });

      const pushRecord: LastGatewayPush = {
        at: new Date().toISOString(),
        deliveryId: (result as any).delivery?.id,
        pushRecordId: result.pushRecordId,
        correlationId,
      };

      const idDisplay = pushRecord.pushRecordId ?? pushRecord.deliveryId ?? 'unknown';
      new Notice(`已推送到 Sideloom · ${idDisplay}`);

      return pushRecord;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('NO_DISPLAY')) {
        new Notice('Gateway 可达，但无可用显示设备。请先配对或订阅 Display。');
      } else {
        new Notice('推送失败：' + msg);
      }
      return null;
    }
  }

  /** 测试 Gateway 连接 */
  async testConnection(): Promise<boolean> {
    const { gateway } = this.settings;
    if (!gateway.baseUrl || !gateway.apiToken) {
      new Notice('请先配置 baseUrl 和 apiToken');
      return false;
    }
    const client = new GatewayClient(gateway.baseUrl, gateway.apiToken);
    try {
      const res = await fetch(`${client.baseUrl}/devices`, {
        headers: { Authorization: `Bearer ${gateway.apiToken}` },
      });
      if (res.ok) {
        new Notice('Gateway 连接成功');
        return true;
      }
      const body = await res.json().catch(() => ({}));
      const code = body?.error?.code ?? res.status;
      new Notice(`Gateway 连接失败 [${code}]`);
      return false;
    } catch (err) {
      new Notice('Gateway 连接失败：' + String(err));
      return false;
    }
  }

  /** 注册为 Producer */
  async registerProducer(name?: string): Promise<{ clientId: string; token: string } | null> {
    const { gateway } = this.settings;
    if (!gateway.baseUrl) {
      new Notice('请先配置 Gateway baseUrl');
      return null;
    }
    const client = new GatewayClient(gateway.baseUrl, gateway.apiToken || '');
    try {
      const result = await client.registerProducer(name ?? 'Foenic Dashboard', gateway.apiToken || undefined);
      new Notice(`已注册 Producer · ${result.clientId}`);
      return result;
    } catch (err) {
      new Notice('注册 Producer 失败：' + String(err));
      return null;
    }
  }
}