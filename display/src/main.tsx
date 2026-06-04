import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { PairingPage } from "./pages/PairingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DebugToast } from "./components/debug/DebugToast";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { bootCheckpoint } from "./utils/debug";
import "./utils/debug";
import "./styles.css";

bootCheckpoint("main_tsx_entry");

const DebugPanel = lazy(() => import("./components/debug/DebugPanel"));

const rootEl = document.getElementById("root");
bootCheckpoint(rootEl ? "root_found" : "root_missing");

createRoot(rootEl!).render(
  <ErrorBoundary>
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
  </ErrorBoundary>
);

bootCheckpoint("render_done");
