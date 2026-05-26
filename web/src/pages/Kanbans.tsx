import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.ts';

type Kanban = {
  id: string;
  name: string;
  type: string;
  status: string;
  version: number;
  content: string;
};

export default function Kanbans() {
  const [kanbans, setKanbans] = useState<Kanban[]>([]);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [newContent, setNewContent] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api.listKanbans();
      setKanbans(data.kanbans);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      await api.createKanban({ name: newName, content: newContent });
      setNewName('');
      setNewContent('');
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此看板?')) return;
    try {
      await api.deleteKanban(id);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handlePush = async (id: string) => {
    try {
      await api.pushKanban(id);
      alert('推送成功');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div>
      <h2>看板管理</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}

      <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.85em', color: '#666' }}>名称</label>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="新看板名称"
            style={{ padding: '0.4rem', border: '1px solid #ccc', borderRadius: 4 }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85em', color: '#666' }}>内容</label>
          <input
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Markdown 内容"
            style={{ padding: '0.4rem', border: '1px solid #ccc', borderRadius: 4, width: 240 }}
          />
        </div>
        <button
          onClick={handleCreate}
          style={{ padding: '0.4rem 1rem', background: '#1976d2', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}
        >
          创建
        </button>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #ddd', textAlign: 'left' }}>
            <th style={{ padding: '0.5rem' }}>名称</th>
            <th style={{ padding: '0.5rem' }}>类型</th>
            <th style={{ padding: '0.5rem' }}>状态</th>
            <th style={{ padding: '0.5rem' }}>版本</th>
            <th style={{ padding: '0.5rem' }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {kanbans.map((k) => (
            <tr key={k.id} style={{ borderBottom: '1px solid #eee' }}>
              <td style={{ padding: '0.5rem' }}>{k.name}</td>
              <td style={{ padding: '0.5rem' }}>{k.type}</td>
              <td style={{ padding: '0.5rem' }}>{k.status}</td>
              <td style={{ padding: '0.5rem' }}>{k.version}</td>
              <td style={{ padding: '0.5rem', display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => handlePush(k.id)} style={{ fontSize: '0.85em', cursor: 'pointer' }}>
                  推送
                </button>
                <button
                  onClick={() => handleDelete(k.id)}
                  style={{ fontSize: '0.85em', color: '#d32f2f', cursor: 'pointer' }}
                >
                  删除
                </button>
              </td>
            </tr>
          ))}
          {kanbans.length === 0 && (
            <tr>
              <td colSpan={5} style={{ padding: '1rem', textAlign: 'center', color: '#999' }}>
                暂无看板
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
