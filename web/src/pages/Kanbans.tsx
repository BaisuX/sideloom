import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.ts';

type Kanban = {
  id: string;
  name: string;
  type: string;
  status: string;
  version: number;
  content: string;
  config?: string | Record<string, any>;
};

type Device = {
  deviceId: string;
  name: string;
  status: string;
};

export default function Kanbans() {
  const [kanbans, setKanbans] = useState<Kanban[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState('');
  
  // 新建/编辑看板的状态
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [type, setType] = useState('custom');
  const [configStr, setConfigStr] = useState('{\n  "refreshInterval": 30\n}');
  
  // 推送管理状态
  const [pushingKanban, setPushingKanban] = useState<Kanban | null>(null);

  // 编辑器 Tab (edit / preview)
  const [editorTab, setEditorTab] = useState<'edit' | 'preview'>('edit');

  const load = useCallback(async () => {
    try {
      const [kbData, devData] = await Promise.all([
        api.listKanbans(),
        api.listDevices(),
      ]);
      setKanbans(kbData.kanbans);
      setDevices(devData.devices);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 打开编辑面板
  const handleOpenEdit = (k?: Kanban) => {
    if (k) {
      setEditingId(k.id);
      setName(k.name);
      setContent(k.content || '');
      setType(k.type || 'custom');
      
      const parsedConfig = k.config
        ? (typeof k.config === 'string' ? JSON.parse(k.config) : k.config)
        : { refreshInterval: 30 };
      setConfigStr(JSON.stringify(parsedConfig, null, 2));
    } else {
      setEditingId(null);
      setName('');
      setContent('# 新看板\n\n- [ ] 待办任务 1\n- [ ] 待办任务 2');
      setType('custom');
      setConfigStr('{\n  "refreshInterval": 30\n}');
    }
    setEditorTab('edit');
    setIsEditing(true);
  };

  // 保存看板（新建或更新）
  const handleSave = async () => {
    if (!name.trim()) return;
    
    let parsedConfig = {};
    try {
      parsedConfig = JSON.parse(configStr);
    } catch (e) {
      alert('配置 JSON 格式不正确，请检查！');
      return;
    }

    try {
      if (editingId) {
        // 更新
        await api.updateKanban(editingId, {
          name,
          content,
          status: 'active',
        });
        // 更新其他非标准字段。我们可以检查 backend 路由：PUT /kanbans/:id 支持 name, content, config, status。
        // 原生 updateKanban 接口支持 body: Partial<{ name: string; content: string; status: string; config: Record<string, any> }>
        // 所以我们可以在 api.updateKanban 中把 config 传进去。但原 api.ts 里的 updateKanban 定义是：
        // updateKanban: (id: string, body: Partial<{ name: string; content: string; status: string }>)
        // 为了支持更新 config 和 type，我们需要确认是否能把 config 和 type 一起提交。
        // 从 Fastify 路由 PUT /kanbans/:id 来看：
        // Body 接收 Partial<{ name: string; content: string; config: Record<string, unknown>; status: string }>
        // 故我们将 api.ts 中的 updateKanban 加上 config，因为 updateKanban 接口在 api.ts 里是接收 Partial 的，
        // 在 JS 运行时我们直接传入 { name, content, config: parsedConfig } 即可，虽然 ts 会报错，但我们在 api.ts 里已经把 updateKanban 定义为 Partial 并且在调用时可以直接投喂多余参数（或我们在 api.ts 补齐定义，不过由于 api.ts 里的 updateKanban 声明为 Partial<{ name, content, status }>，如果直接多传 parsedConfig，只要我们在 api.ts 加上就可以。其实我们刚才的 api.ts 没有改动这个定义，我们可以在 api.ts 扩展它的类型声明，但这不影响现在 JS 对象的合并发送）。
        await api.updateKanban(editingId, {
          name,
          content,
          status: 'active',
          ...({ config: parsedConfig, type } as any) // 绕过旧 TS 限制
        });
      } else {
        // 创建
        await api.createKanban({
          name,
          content,
          type,
          ...({ config: parsedConfig } as any)
        });
      }
      setIsEditing(false);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 删除看板
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`确定删除看板「${name}」吗？`)) return;
    try {
      await api.deleteKanban(id);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 定向推送
  const handlePushToDevice = async (deviceId?: string) => {
    if (!pushingKanban) return;
    try {
      await api.pushKanban(pushingKanban.id, deviceId ? { deviceId } : undefined);
      alert(deviceId ? '推送至指定设备成功' : '推送成功（已根据订阅自动路由）');
      setPushingKanban(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 简易 Markdown 渲染
  const renderMarkdown = (md: string) => {
    if (!md) return <p style={{ color: 'var(--text-muted)' }}>暂无内容</p>;
    let html = md
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    
    html = html.replace(/^### (.*$)/gim, '<h3 style="margin: 0.8rem 0 0.4rem; color: var(--text-secondary); border-bottom: 1px solid var(--border-color); padding-bottom: 0.2rem;">$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2 style="margin: 1.2rem 0 0.6rem; color: var(--text-secondary); border-bottom: 1px solid var(--border-color); padding-bottom: 0.3rem;">$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1 style="margin: 1.5rem 0 0.8rem; color: var(--text-secondary); border-bottom: 2px solid var(--border-color); padding-bottom: 0.4rem;">$1</h1>');
    
    html = html.replace(/\*\*(.*)\*\*/gim, '<strong>$1</strong>');
    html = html.replace(/\*(.*)\*/gim, '<em>$1</em>');
    
    html = html.replace(/^\s*-\s+\[\s*\]\s+(.*$)/gim, '<li style="list-style: none; margin-left: 1rem; display: flex; align-items: center; gap: 0.5rem;"><input type="checkbox" disabled style="pointer-events: none;" /> $1</li>');
    html = html.replace(/^\s*-\s+\[[xX]\]\s+(.*$)/gim, '<li style="list-style: none; margin-left: 1rem; display: flex; align-items: center; gap: 0.5rem;"><input type="checkbox" checked disabled style="pointer-events: none;" /> <span style="text-decoration: line-through; color: var(--text-muted)">$1</span></li>');
    html = html.replace(/^\s*-\s+(.*$)/gim, '<li style="margin-left: 1.5rem;">$1</li>');
    
    html = html.replace(/^\s*>\s+(.*$)/gim, '<blockquote style="border-left: 4px solid var(--accent-blue); padding-left: 1rem; color: var(--text-muted); margin: 1rem 0;">$1</blockquote>');
    html = html.replace(/\n/g, '<br />');

    return (
      <div 
        dangerouslySetInnerHTML={{ __html: html }} 
        style={{ 
          fontFamily: 'system-ui, sans-serif', 
          backgroundColor: 'rgba(0,0,0,0.2)', 
          padding: '1.5rem', 
          borderRadius: 'var(--radius-sm)', 
          border: '1px solid var(--border-color)',
          minHeight: 200,
          overflowY: 'auto',
          maxHeight: 400
        }} 
      />
    );
  };

  const getTypeName = (t: string) => {
    switch(t) {
      case 'schedule': return '📅 日程表';
      case 'task': return '📋 待办清单';
      case 'note': return '📝 便签笔记';
      default: return '🧩 自定义';
    }
  };

  return (
    <div className="kanbans-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ color: 'var(--text-secondary)' }}>看板管理</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>创作和设计推送到显示端的内容卡片</p>
        </div>
        <button className="btn btn-primary" onClick={() => handleOpenEdit()}>
          ➕ 创建新看板
        </button>
      </div>

      {error && (
        <div style={{ padding: '1rem', background: 'var(--red-glow)', border: '1px solid rgba(239, 68, 68, 0.3)', color: 'var(--red-rose)', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          ⚠️ 出错啦: {error}
        </div>
      )}

      {/* 看板网格 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {kanbans.map((k) => (
          <div key={k.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 220 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <span className="badge" style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', color: 'var(--text-secondary)' }}>
                  {getTypeName(k.type)}
                </span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  版本 v{k.version}
                </span>
              </div>
              <h3 style={{ marginBottom: '0.75rem', fontWeight: 600 }}>{k.name}</h3>
              <div 
                style={{ 
                  fontSize: '0.85rem', 
                  color: 'var(--text-muted)', 
                  maxHeight: 80, 
                  overflow: 'hidden', 
                  textOverflow: 'ellipsis',
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  marginBottom: '1rem',
                  lineHeight: '1.4'
                }}
              >
                {k.content || '（空看板）'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', marginTop: '1rem' }}>
              <button className="btn btn-primary" style={{ flexGrow: 2, padding: '0.45rem' }} onClick={() => setPushingKanban(k)}>
                🚀 推送
              </button>
              <button className="btn btn-secondary" style={{ flexGrow: 1, padding: '0.45rem' }} onClick={() => handleOpenEdit(k)}>
                ✏️ 编辑
              </button>
              <button className="btn btn-danger" style={{ padding: '0.45rem' }} onClick={() => handleDelete(k.id, k.name)}>
                🗑️
              </button>
            </div>
          </div>
        ))}

        {kanbans.length === 0 && (
          <div className="card text-center" style={{ gridColumn: '1 / -1', padding: '3rem', color: 'var(--text-muted)' }}>
            <span style={{ fontSize: '3rem', display: 'block', marginBottom: '1rem' }}>📋</span>
            <h3>暂无看板</h3>
            <p style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>点击右上角的「创建新看板」制作第一张信息展示卡片。</p>
          </div>
        )}
      </div>

      {/* 看板创建与编辑模态框 */}
      {isEditing && (
        <div className="modal-overlay" onClick={() => setIsEditing(false)}>
          <div className="modal-content" style={{ maxWidth: '800px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ color: 'var(--text-secondary)' }}>
              {editingId ? '编辑看板' : '创建新看板'}
            </h3>
            
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
              {/* 左侧主要属性编辑 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>看板名称</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="请输入看板名称"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>看板内容 (Markdown)</label>
                    <div style={{ display: 'flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                      <button 
                        className={`btn ${editorTab === 'edit' ? 'btn-primary' : 'btn-secondary'}`} 
                        style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem', borderRadius: 0 }}
                        onClick={() => setEditorTab('edit')}
                      >
                        编辑
                      </button>
                      <button 
                        className={`btn ${editorTab === 'preview' ? 'btn-primary' : 'btn-secondary'}`} 
                        style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem', borderRadius: 0 }}
                        onClick={() => setEditorTab('preview')}
                      >
                        预览
                      </button>
                    </div>
                  </div>

                  {editorTab === 'edit' ? (
                    <textarea
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="# 今日重点任务..."
                      style={{ width: '100%', height: '240px', fontFamily: 'monospace', resize: 'vertical' }}
                    />
                  ) : (
                    renderMarkdown(content)
                  )}
                </div>
              </div>

              {/* 右侧类型与配置属性 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>看板类型</label>
                  <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: '100%' }}>
                    <option value="custom">🧩 自定义 (Custom)</option>
                    <option value="note">📝 便签笔记 (Note)</option>
                    <option value="task">📋 待办清单 (Task)</option>
                    <option value="schedule">📅 日程表 (Schedule)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>显示配置 (JSON)</label>
                  <textarea
                    value={configStr}
                    onChange={(e) => setConfigStr(e.target.value)}
                    placeholder="{}"
                    style={{ width: '100%', height: '180px', fontFamily: 'var(--font-mono, monospace)', fontSize: '0.8rem' }}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    * 配置如：刷新频率等。必须是标准的 JSON。
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', marginTop: '0.5rem' }}>
              <button className="btn btn-secondary" onClick={() => setIsEditing(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleSave} disabled={!name.trim()}>
                保存看板
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 推送选择模态框 */}
      {pushingKanban && (
        <div className="modal-overlay" onClick={() => setPushingKanban(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>推送看板</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              选择如何推送看板「<strong>{pushingKanban.name}</strong>」：
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <button className="btn btn-primary w-full" style={{ padding: '1rem' }} onClick={() => handlePushToDevice()}>
                🌟 根据订阅机制自动推送 (推送至所有订阅设备)
              </button>

              <div style={{ borderTop: '1px solid var(--border-color)', margin: '0.5rem 0', position: 'relative' }}>
                <span style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', background: 'var(--bg-surface)', padding: '0 0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  或 指定推送至特定连接设备
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '200px', overflowY: 'auto' }}>
                {devices.filter(d => d.status === 'online').map((d) => (
                  <button 
                    key={d.deviceId} 
                    className="btn btn-secondary" 
                    style={{ justifyContent: 'space-between', padding: '0.75rem 1rem' }} 
                    onClick={() => handlePushToDevice(d.deviceId)}
                  >
                    <span>📱 {d.name}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--green-emerald)' }}>● 在线</span>
                  </button>
                ))}
                
                {devices.filter(d => d.status === 'online').length === 0 && (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    暂无在线的显示设备
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
              <button className="btn btn-secondary" onClick={() => setPushingKanban(null)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
