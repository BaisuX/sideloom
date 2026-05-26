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

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  pending: { bg: '#fff3e0', fg: '#e65100' },
  delivering: { bg: '#e3f2fd', fg: '#1565c0' },
  delivered: { bg: '#e8f5e9', fg: '#2e7d32' },
  failed: { bg: '#ffebee', fg: '#c62828' },
};

export default function Deliveries() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async () => {
    try {
      const params: { status?: string } = {};
      if (statusFilter) params.status = statusFilter;
      const data = await api.listDeliveries(params);
      setDeliveries(data.deliveries);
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

  return (
    <div>
      <h2>投递状态</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}

      <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem' }}>
        {['', 'pending', 'delivering', 'delivered', 'failed'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            style={{
              padding: '0.3rem 0.8rem',
              border: statusFilter === s ? '2px solid #1976d2' : '1px solid #ccc',
              borderRadius: 4,
              background: statusFilter === s ? '#e3f2fd' : '#fff',
              cursor: 'pointer',
              fontSize: '0.85em',
            }}
          >
            {s || '全部'}
          </button>
        ))}
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #ddd', textAlign: 'left' }}>
            <th style={{ padding: '0.5rem' }}>ID</th>
            <th style={{ padding: '0.5rem' }}>Kanban</th>
            <th style={{ padding: '0.5rem' }}>Display</th>
            <th style={{ padding: '0.5rem' }}>状态</th>
            <th style={{ padding: '0.5rem' }}>创建时间</th>
            <th style={{ padding: '0.5rem' }}>送达时间</th>
          </tr>
        </thead>
        <tbody>
          {deliveries.map((d) => {
            const colors = STATUS_COLORS[d.status] ?? { bg: '#f5f5f5', fg: '#333' };
            return (
              <tr key={d.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace', fontSize: '0.85em' }}>
                  {d.id.slice(0, 8)}...
                </td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace', fontSize: '0.85em' }}>
                  {d.kanbanId.slice(0, 8)}...
                </td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace', fontSize: '0.85em' }}>
                  {d.displayId.slice(0, 8)}...
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <span
                    style={{
                      padding: '0.15rem 0.5rem',
                      borderRadius: 4,
                      fontSize: '0.85em',
                      background: colors.bg,
                      color: colors.fg,
                    }}
                  >
                    {d.status}
                  </span>
                </td>
                <td style={{ padding: '0.5rem' }}>{new Date(d.createdAt).toLocaleString()}</td>
                <td style={{ padding: '0.5rem' }}>
                  {d.deliveredAt ? new Date(d.deliveredAt).toLocaleString() : '-'}
                </td>
              </tr>
            );
          })}
          {deliveries.length === 0 && (
            <tr>
              <td colSpan={6} style={{ padding: '1rem', textAlign: 'center', color: '#999' }}>
                暂无投递记录
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
