import { Routes, Route, NavLink } from 'react-router-dom';
import Devices from './pages/Devices.tsx';
import Kanbans from './pages/Kanbans.tsx';
import Subscriptions from './pages/Subscriptions.tsx';
import Deliveries from './pages/Deliveries.tsx';

const navStyle: React.CSSProperties = {
  display: 'flex',
  gap: '1rem',
  padding: '1rem',
  borderBottom: '1px solid #e0e0e0',
  background: '#fafafa',
};

const linkStyle: React.CSSProperties = {
  textDecoration: 'none',
  color: '#555',
  padding: '0.5rem 1rem',
  borderRadius: '4px',
};

const activeStyle: React.CSSProperties = {
  ...linkStyle,
  color: '#1976d2',
  background: '#e3f2fd',
};

export default function App() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 960, margin: '0 auto' }}>
      <nav style={navStyle}>
        <NavLink to="/devices" style={({ isActive }) => (isActive ? activeStyle : linkStyle)}>
          设备管理
        </NavLink>
        <NavLink to="/kanbans" style={({ isActive }) => (isActive ? activeStyle : linkStyle)}>
          看板管理
        </NavLink>
        <NavLink
          to="/subscriptions"
          style={({ isActive }) => (isActive ? activeStyle : linkStyle)}
        >
          订阅管理
        </NavLink>
        <NavLink to="/deliveries" style={({ isActive }) => (isActive ? activeStyle : linkStyle)}>
          投递状态
        </NavLink>
      </nav>
      <main style={{ padding: '1.5rem' }}>
        <Routes>
          <Route path="/devices" element={<Devices />} />
          <Route path="/kanbans" element={<Kanbans />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/deliveries" element={<Deliveries />} />
          <Route path="*" element={<Devices />} />
        </Routes>
      </main>
    </div>
  );
}
