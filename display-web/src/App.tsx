import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DisplayPage } from './pages/DisplayPage.js';
import { PairingPage } from './pages/PairingPage.js';
import { getSession } from './config.js';

export function App() {
  const hasSession = Boolean(getSession());

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/pair" element={<PairingPage />} />
        <Route path="/display" element={<DisplayPage />} />
        <Route path="/" element={<Navigate to={hasSession ? '/display' : '/pair'} replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
