import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.ts';

type Device = {
  deviceId: string;
  clientId: string;
  name: string;
  status: string;
  lastSeenAt: string;
};

export default function Devices() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // 配对表单状态
  const [pairName, setPairName] = useState('');
  const [pairType, setPairType] = useState('phone');
  const pairToken = 'sideloom-dev-pair';

  // 编辑状态
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [editName, setEditName] = useState('');

  // 二维码配置
  const [showQr, setShowQr] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.listDevices();
      setDevices(data.devices);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  // 手动模拟配对
  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairName.trim()) return;
    setLoading(true);
    try {
      await api.pairDevice({
        pairingToken: pairToken,
        deviceName: pairName,
        deviceType: pairType,
      });
      setPairName('');
      load();
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // 重命名
  const handleRename = async () => {
    if (!editingDevice || !editName.trim()) return;
    try {
      await api.updateDevice(editingDevice.deviceId, { name: editName });
      setEditingDevice(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 解除绑定
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`确定要解除设备「${name}」的绑定吗？这将清除其所有订阅和推送历史！`)) return;
    try {
      await api.deleteDevice(id);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 拼接二维码内容
  // 尽量推测 Core 服务的 IP 地址
  const hostIp = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? '192.168.1.100' // 回退提示
    : window.location.hostname;
  
  const qrData = JSON.stringify({
    pairingToken: pairToken,
    wsUrl: `ws://${hostIp}:3000/ws`,
    httpUrl: `http://${hostIp}:3000`
  });

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrData)}`;

  return (
    <div className="devices-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ color: 'var(--text-secondary)' }}>设备管理</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>配对、修改和管理协同显示终端</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-secondary" onClick={() => setShowQr(!showQr)}>
            {showQr ? '隐藏配对码' : '📱 扫码配对新设备'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '1rem', background: 'var(--red-glow)', border: '1px solid rgba(239, 68, 68, 0.3)', color: 'var(--red-rose)', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          ⚠️ 出错啦: {error}
        </div>
      )}

      {/* 配对向导面板 */}
      {showQr && (
        <div className="card glass-panel" style={{ marginBottom: '2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '2rem', alignItems: 'center' }}>
          <div style={{ textAlign: 'center' }}>
            <h4 style={{ marginBottom: '1rem' }}>Sideloom 手机扫码配对</h4>
            <div style={{ background: 'white', padding: '1rem', display: 'inline-block', borderRadius: 'var(--radius-sm)', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>
              <img src={qrImageUrl} alt="Pairing QR Code" style={{ display: 'block', width: 180, height: 180 }} />
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
              请在 Sideloom 手机客户端中扫描此二维码
            </p>
          </div>
          <div>
            <h4 style={{ marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>配对详细配置</h4>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div><strong>配对凭证 (Token):</strong> <code style={{ color: 'var(--accent-blue)' }}>{pairToken}</code></div>
              <div><strong>Core 局域网服务地址:</strong> <code style={{ color: 'var(--accent-blue)' }}>ws://{hostIp}:3000/ws</code></div>
              <p style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}>
                * 若您是在电脑本地进行开发调试，也可以在下方进行<strong>手动模拟配对</strong>以创建虚拟测试终端。
              </p>
            </div>
            <form onSubmit={handlePair} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  value={pairName}
                  onChange={(e) => setPairName(e.target.value)}
                  placeholder="新模拟设备名称 (如: iPad mini)"
                  style={{ flexGrow: 1 }}
                />
                <select value={pairType} onChange={(e) => setPairType(e.target.value)}>
                  <option value="phone">手机 (Phone)</option>
                  <option value="tablet">平板 (Tablet)</option>
                  <option value="browser-display">网页端 (Web)</option>
                </select>
              </div>
              <button type="submit" disabled={loading || !pairName.trim()} className="btn btn-primary w-full">
                {loading ? '配对中...' : '🛠️ 确认模拟配对'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 设备网格 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
        {devices.map((d) => (
          <div key={d.deviceId} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 180 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <span style={{ fontSize: '2.5rem' }}>
                  {d.deviceId.includes('tablet') || d.name.toLowerCase().includes('pad') ? '📱' : '📱'}
                </span>
                <span className={`badge ${d.status === 'online' ? 'badge-online' : 'badge-offline'}`}>
                  <span className={`pulse-dot ${d.status === 'online' ? 'online' : 'offline'}`} />
                  {d.status === 'online' ? '在线' : '离线'}
                </span>
              </div>
              <h3 style={{ marginBottom: '0.5rem', fontWeight: 600 }}>{d.name}</h3>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                <div style={{ marginBottom: '0.2rem' }}>ID: <code style={{ fontFamily: 'monospace' }}>{d.deviceId}</code></div>
                <div>活跃: {new Date(d.lastSeenAt).toLocaleString()}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
              <button
                className="btn btn-secondary"
                style={{ flexGrow: 1, padding: '0.4rem' }}
                onClick={() => {
                  setEditingDevice(d);
                  setEditName(d.name);
                }}
              >
                ✏️ 重命名
              </button>
              <button
                className="btn btn-danger"
                style={{ flexGrow: 1, padding: '0.4rem' }}
                onClick={() => handleDelete(d.deviceId, d.name)}
              >
                🗑️ 解除绑定
              </button>
            </div>
          </div>
        ))}

        {devices.length === 0 && (
          <div className="card text-center" style={{ gridColumn: '1 / -1', padding: '3rem', color: 'var(--text-muted)' }}>
            <span style={{ fontSize: '3rem', display: 'block', marginBottom: '1rem' }}>📡</span>
            <h3>暂无配对设备</h3>
            <p style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>点击右上角的「扫码配对新设备」开始添加您的手机终端。</p>
          </div>
        )}
      </div>

      {/* 重命名模态框 */}
      {editingDevice && (
        <div className="modal-overlay" onClick={() => setEditingDevice(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>重命名设备</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="请输入新的设备名称"
                style={{ width: '100%' }}
              />
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setEditingDevice(null)}>
                  取消
                </button>
                <button className="btn btn-primary" onClick={handleRename} disabled={!editName.trim()}>
                  确认修改
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
