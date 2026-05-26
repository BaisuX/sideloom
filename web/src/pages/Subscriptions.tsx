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

type Device = { deviceId: string; name: string; status: string };
type Kanban = { id: string; name: string; type: string };

export default function Subscriptions() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [kanbans, setKanbans] = useState<Kanban[]>([]);
  const [error, setError] = useState('');

  // 选中的左侧设备
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  // 新增订阅表单状态
  const [newKanbanId, setNewKanbanId] = useState('');
  const [newMode, setNewMode] = useState<'pinned' | 'rotation' | 'on_demand'>('pinned');
  const [newPriority, setNewPriority] = useState(0);
  const [formLoading, setFormLoading] = useState(false);

  // 行内编辑状态
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<'pinned' | 'rotation' | 'on_demand'>('pinned');
  const [editPriority, setEditPriority] = useState(0);

  const load = useCallback(async () => {
    try {
      const [devData, kbData] = await Promise.all([
        api.listDevices(),
        api.listKanbans(),
      ]);
      setDevices(devData.devices);
      setKanbans(kbData.kanbans);
      
      let activeId = selectedDeviceId;
      // 如果没有选择任何设备且有设备存在，默认选择第一个
      if (!activeId && devData.devices.length > 0) {
        activeId = devData.devices[0].deviceId;
        setSelectedDeviceId(activeId);
      }

      if (activeId) {
        const subData = await api.listSubscriptions({ displayId: activeId });
        setSubs(subData.subscriptions);
      } else {
        setSubs([]);
      }
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    load();
  }, [load]);

  // 创建订阅
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeviceId || !newKanbanId) return;
    setFormLoading(true);
    try {
      await api.createSubscription({
        displayId: selectedDeviceId,
        kanbanId: newKanbanId,
        mode: newMode,
        priority: newPriority,
      });
      setNewKanbanId('');
      setNewMode('pinned');
      setNewPriority(0);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setFormLoading(false);
    }
  };

  // 快捷切换启用/禁用
  const handleToggleEnabled = async (sub: Subscription) => {
    try {
      await api.updateSubscription(sub.id, { enabled: !sub.enabled });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 开启编辑状态
  const startEdit = (sub: Subscription) => {
    setEditingSubId(sub.id);
    setEditMode(sub.mode as any);
    setEditPriority(sub.priority);
  };

  // 保存行内编辑的优先级和模式
  const handleSaveEdit = async (id: string) => {
    try {
      await api.updateSubscription(id, {
        mode: editMode,
        priority: editPriority
      });
      setEditingSubId(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 删除订阅
  const handleDelete = async (id: string) => {
    if (!confirm('确定取消此看板订阅吗?')) return;
    try {
      await api.deleteSubscription(id);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 获取对应 ID 的显示名称
  const getKanbanInfo = (id: string) => kanbans.find((k) => k.id === id);
  const getSelectedDeviceName = () => devices.find((d) => d.deviceId === selectedDeviceId)?.name ?? '未知设备';

  // 过滤出当前选中设备的订阅列表
  const currentDeviceSubs = subs.filter(s => s.displayId === selectedDeviceId);

  // 可用于当前设备新增订阅的看板列表（排除掉已订阅的，避免 409 冲突）
  const availableKanbans = kanbans.filter(
    k => !currentDeviceSubs.some(s => s.kanbanId === k.id)
  );

  return (
    <div className="subscriptions-page">
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ color: 'var(--text-secondary)' }}>订阅管理</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>配置及调度不同设备展示哪些看板内容</p>
      </div>

      {error && (
        <div style={{ padding: '1rem', background: 'var(--red-glow)', border: '1px solid rgba(239, 68, 68, 0.3)', color: 'var(--red-rose)', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          ⚠️ 出错啦: {error}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '2rem', alignItems: 'flex-start' }}>
        {/* 左侧设备列表 Master */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h4 style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>
            选择设备
          </h4>
          {devices.map((d) => (
            <div 
              key={d.deviceId}
              onClick={() => setSelectedDeviceId(d.deviceId)}
              style={{
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                backgroundColor: selectedDeviceId === d.deviceId ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-surface)',
                border: selectedDeviceId === d.deviceId ? '1px solid var(--accent-blue)' : '1px solid var(--border-color)',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontWeight: 600, color: selectedDeviceId === d.deviceId ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                  📱 {d.name}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {subs.filter(s => s.displayId === d.deviceId).length} 个看板订阅
                </div>
              </div>
              <span className={`pulse-dot ${d.status === 'online' ? 'online' : 'offline'}`} />
            </div>
          ))}

          {devices.length === 0 && (
            <div className="card text-center" style={{ color: 'var(--text-muted)', padding: '2rem' }}>
              无可用设备
            </div>
          )}
        </div>

        {/* 右侧订阅详情 Detail */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {selectedDeviceId ? (
            <>
              {/* 设备看板详情 */}
              <div className="card glass-panel" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
                  <div>
                    <h3 style={{ color: 'var(--text-secondary)' }}>「{getSelectedDeviceName()}」的展示看板</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>编辑设备关联的看板展示模式及权重优先级</p>
                  </div>
                </div>

                {/* 订阅看板表格列表 */}
                <div className="table-container" style={{ marginBottom: '1.5rem' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>看板名称</th>
                        <th>展示模式</th>
                        <th>权重优先级</th>
                        <th>是否启用</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentDeviceSubs.map((s) => {
                        const kInfo = getKanbanInfo(s.kanbanId);
                        const isEditingThis = editingSubId === s.id;
                        
                        return (
                          <tr key={s.id}>
                            <td style={{ fontWeight: 500 }}>
                              {kInfo ? kInfo.name : s.kanbanId.slice(0, 8)}
                              {kInfo && (
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '0.5rem', display: 'block' }}>
                                  类型: {kInfo.type}
                                </span>
                              )}
                            </td>
                            <td>
                              {isEditingThis ? (
                                <select 
                                  value={editMode} 
                                  onChange={(e) => setEditMode(e.target.value as any)}
                                  style={{ padding: '0.3rem', fontSize: '0.85rem' }}
                                >
                                  <option value="pinned">固定常亮 (pinned)</option>
                                  <option value="rotation">定时轮播 (rotation)</option>
                                  <option value="on_demand">按需唤醒 (on_demand)</option>
                                </select>
                              ) : (
                                <code style={{ color: 'var(--text-secondary)' }}>{s.mode}</code>
                              )}
                            </td>
                            <td>
                              {isEditingThis ? (
                                <input
                                  type="number"
                                  value={editPriority}
                                  onChange={(e) => setEditPriority(Number(e.target.value))}
                                  style={{ padding: '0.3rem', width: '70px', fontSize: '0.85rem' }}
                                />
                              ) : (
                                <span style={{ fontFamily: 'monospace' }}>{s.priority}</span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`badge ${s.enabled ? 'badge-online' : 'badge-offline'}`}
                                style={{ cursor: 'pointer', userSelect: 'none' }}
                                onClick={() => handleToggleEnabled(s)}
                              >
                                {s.enabled ? '已启用' : '已禁用'}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.5rem' }}>
                                {isEditingThis ? (
                                  <>
                                    <button 
                                      className="btn btn-primary" 
                                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                                      onClick={() => handleSaveEdit(s.id)}
                                    >
                                      保存
                                    </button>
                                    <button 
                                      className="btn btn-secondary" 
                                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                                      onClick={() => setEditingSubId(null)}
                                    >
                                      取消
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button 
                                      className="btn btn-secondary" 
                                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                                      onClick={() => startEdit(s)}
                                    >
                                      ⚙️ 配置
                                    </button>
                                    <button 
                                      className="btn btn-danger" 
                                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                                      onClick={() => handleDelete(s.id)}
                                    >
                                      🗑️ 解绑
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      
                      {currentDeviceSubs.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                            该设备目前没有订阅任何展示看板
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 快捷订阅看板表单 */}
              <div className="card" style={{ padding: '1.5rem' }}>
                <h4 style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>🔗 为该设备订阅新看板</h4>
                <form onSubmit={handleCreate} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flexGrow: 2, minWidth: '180px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>选择看板</label>
                    <select
                      value={newKanbanId}
                      onChange={(e) => setNewKanbanId(e.target.value)}
                      style={{ width: '100%' }}
                      required
                    >
                      <option value="">点击选择看板</option>
                      {availableKanbans.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name} ({k.type})
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flexGrow: 1, minWidth: '130px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>展示模式</label>
                    <select
                      value={newMode}
                      onChange={(e) => setNewMode(e.target.value as any)}
                      style={{ width: '100%' }}
                    >
                      <option value="pinned">固定常亮 (pinned)</option>
                      <option value="rotation">定时轮播 (rotation)</option>
                      <option value="on_demand">按需唤醒 (on_demand)</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', width: '80px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>优先级</label>
                    <input
                      type="number"
                      value={newPriority}
                      onChange={(e) => setNewPriority(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <button 
                    type="submit" 
                    className="btn btn-primary" 
                    style={{ height: '38px' }}
                    disabled={formLoading || !newKanbanId}
                  >
                    {formLoading ? '关联中...' : '确认订阅'}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="card text-center" style={{ padding: '4rem', color: 'var(--text-muted)' }}>
              <span style={{ fontSize: '3rem', display: 'block', marginBottom: '1rem' }}>🔗</span>
              <h3>选择左侧设备开始管理订阅</h3>
              <p style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>订阅是连接「看板卡片」与「显示硬件」的路由纽带。</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
