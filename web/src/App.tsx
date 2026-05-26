import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, useNavigate, useLocation } from 'react-router-dom';
import Devices from './pages/Devices.tsx';
import Kanbans from './pages/Kanbans.tsx';
import Subscriptions from './pages/Subscriptions.tsx';
import Deliveries from './pages/Deliveries.tsx';
import { getBearerToken, setBearerToken } from './api.ts';

export default function App() {
  const [tokenInput, setTokenInput] = useState(getBearerToken());
  const [isAuthed, setIsAuthed] = useState(Boolean(getBearerToken()));
  const [showConfig, setShowConfig] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setIsAuthed(Boolean(getBearerToken()));
    // 默认跳转到设备管理
    if (location.pathname === '/') {
      navigate('/devices');
    }
  }, [location.pathname, navigate]);

  const handleConnect = () => {
    setBearerToken(tokenInput);
    setIsAuthed(Boolean(tokenInput.trim()));
    setShowConfig(false);
    // 刷新页面状态，让各子组件重新加载 API
    window.location.reload();
  };

  return (
    <div className="app-container">
      {/* 侧边栏 */}
      <aside className="sidebar">
        <div className="logo-section">
          <div className="logo-icon">S</div>
          <span className="logo-text">Sideloom</span>
        </div>
        
        <nav className="nav-menu">
          <NavLink to="/devices" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">📱</span>
            <span className="nav-label">设备管理</span>
          </NavLink>
          <NavLink to="/kanbans" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">📋</span>
            <span className="nav-label">看板管理</span>
          </NavLink>
          <NavLink to="/subscriptions" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">🔗</span>
            <span className="nav-label">订阅管理</span>
          </NavLink>
          <NavLink to="/deliveries" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">🚀</span>
            <span className="nav-label">投递状态</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <button className="btn btn-secondary w-full" onClick={() => setShowConfig(true)}>
            ⚙️ 网关配置
          </button>
        </div>
      </aside>

      {/* 右侧主区域 */}
      <div className="main-content">
        <header className="main-header">
          <h1 className="page-title">Sideloom 控制台</h1>
          <div className="header-status">
            <span className={`pulse-dot ${isAuthed ? 'online' : 'offline'}`}></span>
            <span style={{ color: isAuthed ? 'var(--green-emerald)' : 'var(--yellow-amber)' }}>
              {isAuthed ? '已连接网关' : '未连接网关'}
            </span>
          </div>
        </header>

        <main className="content-viewport fade-in">
          {isAuthed ? (
            <Routes>
              <Route path="/devices" element={<Devices />} />
              <Route path="/kanbans" element={<Kanbans />} />
              <Route path="/subscriptions" element={<Subscriptions />} />
              <Route path="/deliveries" element={<Deliveries />} />
              <Route path="*" element={<Devices />} />
            </Routes>
          ) : (
            <div className="auth-alert-container">
              <div className="card glass-panel text-center auth-card">
                <span className="auth-lock-icon">🔒</span>
                <h2>需要网关凭证</h2>
                <p>请输入 Sideloom Core 的 Bearer Token 以访问管理面板。</p>
                <div className="auth-form">
                  <input
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="粘贴 Core bearer token"
                    type="password"
                    className="w-full text-center"
                  />
                  <button onClick={handleConnect} className="btn btn-primary w-full">
                    连接网关
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 网关配置模态框 */}
      {showConfig && (
        <div className="modal-overlay" onClick={() => setShowConfig(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>网关 Token 配置</h3>
            <p style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              配置用于与本地 Core 服务的 API 通信鉴权 Token。
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="粘贴 Core bearer token"
                type="password"
                style={{ width: '100%' }}
              />
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setShowConfig(false)}>
                  取消
                </button>
                <button className="btn btn-primary" onClick={handleConnect}>
                  保存连接
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
