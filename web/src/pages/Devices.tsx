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

  return (
    <div>
      <h2>设备管理</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #ddd', textAlign: 'left' }}>
            <th style={{ padding: '0.5rem' }}>名称</th>
            <th style={{ padding: '0.5rem' }}>状态</th>
            <th style={{ padding: '0.5rem' }}>最后在线</th>
            <th style={{ padding: '0.5rem' }}>Device ID</th>
          </tr>
        </thead>
        <tbody>
          {devices.map((d) => (
            <tr key={d.deviceId} style={{ borderBottom: '1px solid #eee' }}>
              <td style={{ padding: '0.5rem' }}>{d.name}</td>
              <td style={{ padding: '0.5rem' }}>
                <span
                  style={{
                    display: 'inline-block',
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: d.status === 'online' ? '#4caf50' : '#bbb',
                    marginRight: 6,
                  }}
                />
                {d.status}
              </td>
              <td style={{ padding: '0.5rem' }}>{new Date(d.lastSeenAt).toLocaleString()}</td>
              <td style={{ padding: '0.5rem', fontFamily: 'monospace', fontSize: '0.85em' }}>
                {d.deviceId.slice(0, 8)}...
              </td>
            </tr>
          ))}
          {devices.length === 0 && (
            <tr>
              <td colSpan={4} style={{ padding: '1rem', textAlign: 'center', color: '#999' }}>
                暂无设备
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
