import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.ts';

type Subscription = {
  id: string;
  displayId: string;
  kanbanId: string;
  mode: string;
  priority: number;
  enabled: boolean;
};

type Device = { deviceId: string; name: string };
type Kanban = { id: string; name: string };

export default function Subscriptions() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [kanbans, setKanbans] = useState<Kanban[]>([]);
  const [error, setError] = useState('');

  // Form state
  const [selDisplay, setSelDisplay] = useState('');
  const [selKanban, setSelKanban] = useState('');
  const [selMode, setSelMode] = useState<'pinned' | 'rotation' | 'on_demand'>('pinned');
  const [selPriority, setSelPriority] = useState(0);

  const load = useCallback(async () => {
    try {
      const [subData, devData, kbData] = await Promise.all([
        api.listSubscriptions({}),
        api.listDevices(),
        api.listKanbans(),
      ]);
      setSubs(subData.subscriptions);
      setDevices(devData.devices);
      setKanbans(kbData.kanbans);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async () => {
    if (!selDisplay || !selKanban) return;
    try {
      await api.createSubscription({
        displayId: selDisplay,
        kanbanId: selKanban,
        mode: selMode,
        priority: selPriority,
      });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleToggle = async (sub: Subscription) => {
    try {
      await api.updateSubscription(sub.id, { enabled: !sub.enabled });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此订阅?')) return;
    try {
      await api.deleteSubscription(id);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const deviceName = (id: string) => devices.find((d) => d.deviceId === id)?.name ?? id.slice(0, 8);
  const kanbanName = (id: string) => kanbans.find((k) => k.id === id)?.name ?? id.slice(0, 8);

  return (
    <div>
      <h2>订阅管理</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}

      <div
        style={{
          marginBottom: '1rem',
          padding: '1rem',
          background: '#f9f9f9',
          borderRadius: 4,
          display: 'flex',
          gap: '0.5rem',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.85em', color: '#666' }}>Display</label>
          <select
            value={selDisplay}
            onChange={(e) => setSelDisplay(e.target.value)}
            style={{ padding: '0.4rem' }}
          >
            <option value="">选择设备</option>
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85em', color: '#666' }}>Kanban</label>
          <select
            value={selKanban}
            onChange={(e) => setSelKanban(e.target.value)}
            style={{ padding: '0.4rem' }}
          >
            <option value="">选择看板</option>
            {kanbans.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85em', color: '#666' }}>模式</label>
          <select value={selMode} onChange={(e) => setSelMode(e.target.value as 'pinned')} style={{ padding: '0.4rem' }}>
            <option value="pinned">pinned</option>
            <option value="rotation">rotation</option>
            <option value="on_demand">on_demand</option>
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85em', color: '#666' }}>优先级</label>
          <input
            type="number"
            value={selPriority}
            onChange={(e) => setSelPriority(Number(e.target.value))}
            style={{ padding: '0.4rem', width: 60 }}
          />
        </div>
        <button
          onClick={handleCreate}
          style={{ padding: '0.4rem 1rem', background: '#1976d2', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}
        >
          创建订阅
        </button>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #ddd', textAlign: 'left' }}>
            <th style={{ padding: '0.5rem' }}>Display</th>
            <th style={{ padding: '0.5rem' }}>Kanban</th>
            <th style={{ padding: '0.5rem' }}>模式</th>
            <th style={{ padding: '0.5rem' }}>优先级</th>
            <th style={{ padding: '0.5rem' }}>状态</th>
            <th style={{ padding: '0.5rem' }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {subs.map((s) => (
            <tr key={s.id} style={{ borderBottom: '1px solid #eee' }}>
              <td style={{ padding: '0.5rem' }}>{deviceName(s.displayId)}</td>
              <td style={{ padding: '0.5rem' }}>{kanbanName(s.kanbanId)}</td>
              <td style={{ padding: '0.5rem' }}>{s.mode}</td>
              <td style={{ padding: '0.5rem' }}>{s.priority}</td>
              <td style={{ padding: '0.5rem' }}>
                <span
                  style={{
                    padding: '0.15rem 0.5rem',
                    borderRadius: 4,
                    fontSize: '0.85em',
                    background: s.enabled ? '#e8f5e9' : '#ffebee',
                    color: s.enabled ? '#2e7d32' : '#c62828',
                    cursor: 'pointer',
                  }}
                  onClick={() => handleToggle(s)}
                >
                  {s.enabled ? '启用' : '禁用'}
                </span>
              </td>
              <td style={{ padding: '0.5rem' }}>
                <button
                  onClick={() => handleDelete(s.id)}
                  style={{ fontSize: '0.85em', color: '#d32f2f', cursor: 'pointer' }}
                >
                  删除
                </button>
              </td>
            </tr>
          ))}
          {subs.length === 0 && (
            <tr>
              <td colSpan={6} style={{ padding: '1rem', textAlign: 'center', color: '#999' }}>
                暂无订阅
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
