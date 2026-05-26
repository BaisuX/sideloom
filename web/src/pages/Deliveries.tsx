import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.ts';

type Delivery = {
  id: string;
  kanbanId: string;
  displayId: string;
  status: string;
  createdAt: string;
  deliveredAt?: string;
};

type Device = { deviceId: string; name: string };
type Kanban = { id: string; name: string };

export default function Deliveries() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [kanbans, setKanbans] = useState<Kanban[]>([]);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async () => {
    try {
      const params: { status?: string } = {};
      if (statusFilter) params.status = statusFilter;
      
      const [delivData, devData, kbData] = await Promise.all([
        api.listDeliveries(params),
        api.listDevices(),
        api.listKanbans(),
      ]);

      setDeliveries(delivData.deliveries);
      setDevices(devData.devices);
      setKanbans(kbData.kanbans);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const getDeviceName = (id: string) => devices.find((d) => d.deviceId === id)?.name ?? `📱 ${id.slice(0, 8)}`;
  const getKanbanName = (id: string) => kanbans.find((k) => k.id === id)?.name ?? `📋 ${id.slice(0, 8)}`;

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'delivered': return 'badge-online';
      case 'delivering': return 'badge-delivering';
      case 'pending': return 'badge-pending';
      case 'failed': return 'badge-failed';
      default: return 'badge-offline';
    }
  };

  const getStatusName = (status: string) => {
    switch (status) {
      case 'delivered': return '✓ 已送达';
      case 'delivering': return '⚡ 投递中';
      case 'pending': return '⏳ 待投递';
      case 'failed': return '✗ 失败';
      default: return status;
    }
  };

  return (
    <div className="deliveries-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ color: 'var(--text-secondary)' }}>投递状态</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>监控看板推送至各端物理屏幕的实时投递日志</p>
        </div>
      </div>

      {error && (
        <div style={{ padding: '1rem', background: 'var(--red-glow)', border: '1px solid rgba(239, 68, 68, 0.3)', color: 'var(--red-rose)', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          ⚠️ 出错啦: {error}
        </div>
      )}

      {/* 投递统计看板 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="card glass-panel" style={{ textAlign: 'center', padding: '1.25rem' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>全部推送总数</span>
          <h2 style={{ fontSize: '2rem', marginTop: '0.5rem', color: 'var(--text-primary)' }}>{deliveries.length}</h2>
        </div>
        <div className="card glass-panel" style={{ textAlign: 'center', padding: '1.25rem', borderLeft: '3px solid var(--green-emerald)' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>成功送达</span>
          <h2 style={{ fontSize: '2rem', marginTop: '0.5rem', color: 'var(--green-emerald)' }}>
            {deliveries.filter(d => d.status === 'delivered').length}
          </h2>
        </div>
        <div className="card glass-panel" style={{ textAlign: 'center', padding: '1.25rem', borderLeft: '3px solid var(--accent-blue)' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>活跃传输中</span>
          <h2 style={{ fontSize: '2rem', marginTop: '0.5rem', color: 'var(--accent-blue)' }}>
            {deliveries.filter(d => d.status === 'delivering' || d.status === 'pending').length}
          </h2>
        </div>
        <div className="card glass-panel" style={{ textAlign: 'center', padding: '1.25rem', borderLeft: '3px solid var(--red-rose)' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>推送失败</span>
          <h2 style={{ fontSize: '2rem', marginTop: '0.5rem', color: 'var(--red-rose)' }}>
            {deliveries.filter(d => d.status === 'failed').length}
          </h2>
        </div>
      </div>

      {/* 状态过滤选项 */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginRight: '0.5rem' }}>状态筛选:</span>
        {['', 'pending', 'delivering', 'delivered', 'failed'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`btn ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`}
            style={{
              padding: '0.35rem 0.9rem',
              fontSize: '0.8rem',
              borderRadius: '50px'
            }}
          >
            {s === '' ? '全部记录' : getStatusName(s)}
          </button>
        ))}
      </div>

      {/* 投递历史列表 */}
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>投递 ID</th>
              <th>推送看板</th>
              <th>接收终端</th>
              <th>传输状态</th>
              <th>创建时间</th>
              <th>送达耗时</th>
            </tr>
          </thead>
          <tbody>
            {deliveries.map((d) => {
              const start = new Date(d.createdAt).getTime();
              const end = d.deliveredAt ? new Date(d.deliveredAt).getTime() : null;
              const duration = end ? `${((end - start) / 1000).toFixed(2)}s` : '-';

              return (
                <tr key={d.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {d.id.slice(0, 8)}...
                  </td>
                  <td style={{ fontWeight: 500 }}>
                    {getKanbanName(d.kanbanId)}
                  </td>
                  <td>
                    {getDeviceName(d.displayId)}
                  </td>
                  <td>
                    <span className={`badge ${getStatusBadgeClass(d.status)}`}>
                      {getStatusName(d.status)}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>
                    {new Date(d.createdAt).toLocaleString()}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontWeight: 600, color: d.deliveredAt ? 'var(--green-emerald)' : 'var(--text-muted)' }}>
                    {duration}
                  </td>
                </tr>
              );
            })}
            
            {deliveries.length === 0 && (
              <tr>
                <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  无符合筛选条件的投递记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
