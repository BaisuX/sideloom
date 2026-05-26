import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { pairDevice, checkCoreHealth } from '../api/core-client.js';
import {
  getDefaultCoreBaseUrl,
  getSession,
  getStoredCoreBaseUrl,
  saveSession,
  setStoredCoreBaseUrl,
} from '../config.js';

const DEFAULT_PAIRING_TOKEN = 'sideloom-dev-pair';

export function PairingPage() {
  const navigate = useNavigate();
  const [coreBaseUrl, setCoreBaseUrl] = useState(
    () => getStoredCoreBaseUrl() || getDefaultCoreBaseUrl() || '',
  );
  const [deviceName, setDeviceName] = useState('我的展示屏');
  const [pairingToken, setPairingToken] = useState(DEFAULT_PAIRING_TOKEN);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coreOnline, setCoreOnline] = useState<boolean | null>(null);

  useEffect(() => {
    if (getSession()) {
      navigate('/display', { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;
    checkCoreHealth(coreBaseUrl || undefined).then((ok) => {
      if (!cancelled) setCoreOnline(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [coreBaseUrl]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const base = coreBaseUrl.trim();
      if (base) setStoredCoreBaseUrl(base);

      const result = await pairDevice(
        {
          pairingToken,
          deviceName: deviceName.trim(),
          deviceType: 'browser-display',
          capabilities: [
            'markdown',
            `screen:${window.screen.width}x${window.screen.height}`,
            `dpr:${window.devicePixelRatio}`,
          ],
        },
        base || undefined,
      );

      saveSession({
        token: result.token,
        deviceName: deviceName.trim(),
        displayId: result.displayId,
        clientId: result.clientId,
        wsUrl: result.wsUrl,
        coreBaseUrl: base,
      });

      navigate('/display', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '配对失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <div className="card">
        <h1 style={{ marginTop: 0 }}>配对 Sideloom Core</h1>
        <p style={{ color: 'var(--muted)', marginBottom: '1.5rem' }}>
          将本设备注册为 <code>role=display</code> 的展示终端，通过 REST 配对后建立 WebSocket 接收看板内容。
        </p>

        {coreOnline !== null && (
          <p style={{ fontSize: '0.875rem', color: coreOnline ? 'var(--accent)' : 'var(--danger)' }}>
            Core 状态：{coreOnline ? '在线' : '不可达（请先启动 core 服务）'}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="coreBaseUrl">Core 地址（留空则使用开发代理）</label>
            <input
              id="coreBaseUrl"
              placeholder="http://192.168.x.x:3000"
              value={coreBaseUrl}
              onChange={(e) => setCoreBaseUrl(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="deviceName">设备名称</label>
            <input
              id="deviceName"
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="pairingToken">配对码</label>
            <input
              id="pairingToken"
              required
              value={pairingToken}
              onChange={(e) => setPairingToken(e.target.value)}
            />
          </div>

          {error && <p className="error-text">{error}</p>}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '配对中…' : '开始配对'}
          </button>
        </form>
      </div>
    </div>
  );
}
