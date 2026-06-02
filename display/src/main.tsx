import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { PairingPage } from "./pages/PairingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DebugToast } from "./components/debug/DebugToast";
import "./utils/debug";
import "./styles.css";

const DebugPanel = lazy(() => import("./components/debug/DebugPanel"));

createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <Routes>
      <Route path="/" element={<PairingPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
    </Routes>
    <Suspense fallback={null}>
      <DebugPanel />
    </Suspense>
    <DebugToast />
  </HashRouter>
);
