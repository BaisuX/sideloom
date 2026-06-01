import { useState, useEffect, FormEvent, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import QrScanner from "qr-scanner";
import { getStore, setStore } from "../utils";
import { getKnownCoreAddresses, rememberCoreAddress } from "../utils/store";
import { scanLocalCores, type ScanResult } from "../utils/network-scan";
import { getDeviceDefaultName } from "../utils/device-info";
import "./PairingPage.css";

export function PairingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [codeInput, setCodeInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [nameInput, setNameInput] = useState(() => {
    const detected = getDeviceDefaultName();
    console.log("[Display] DeviceName 初始化", {
      detected,
      ua: typeof navigator !== "undefined" ? navigator.userAgent : "(no navigator)",
    });
    return detected;
  });
  const [pairing, setPairing] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const [scanning, setScanning] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [scanResult, setScanResult] = useState<{ core: string; code: string } | null>(null);

  // Core 地址候选列表（历史 + 扫描）
  const [coreOptions, setCoreOptions] = useState<ScanResult[]>(() => {
    return getKnownCoreAddresses().map((address) => ({
      host: address.split(":")[0] || address,
      port: parseInt(address.split(":")[1] || "30001", 10),
      address,
      source: "history" as const,
    }));
  });
  const [networkScanning, setNetworkScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const scanAbortRef = useRef<AbortController | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);

  function playScanSound() {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const tones = [
        { freq: 880, start: 0, dur: 0.08 },
        { freq: 1320, start: 0.1, dur: 0.12 },
      ];
      for (const t of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = t.freq;
        gain.gain.setValueAtTime(0, now + t.start);
        gain.gain.linearRampToValueAtTime(0.3, now + t.start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + t.start);
        osc.stop(now + t.start + t.dur);
      }
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(80);
      }
    } catch (e) {
      console.warn("[Display] Pairing: 播放扫码音效失败", e);
    }
  }

  useEffect(() => {
    const store = getStore();
    if (store.baseUrl) setUrlInput(store.baseUrl as string);

    let coreParam = searchParams.get("core");
    let codeParam = searchParams.get("code");
    let pairFlag = searchParams.get("pair");

    if (!coreParam || !codeParam) {
      const params = new URLSearchParams(window.location.search);
      coreParam = coreParam || params.get("core");
      codeParam = codeParam || params.get("code");
      pairFlag = pairFlag || params.get("pair");
    }
    if (!coreParam || !codeParam) {
      const h = window.location.hash;
      const qi = h.indexOf("?");
      if (qi > -1) {
        const hp = new URLSearchParams(h.slice(qi + 1));
        coreParam = coreParam || hp.get("core");
        codeParam = codeParam || hp.get("code");
        pairFlag = pairFlag || hp.get("pair");
      }
    }

    if (coreParam && codeParam && pairFlag === "1") {
      // QR code auto-pairing
      setUrlInput(coreParam);
      setCodeInput(codeParam);
      autoPair(coreParam, codeParam);
    }
  }, []);

  async function autoPair(core: string, code: string) {
    setErrMsg("");
    setPairing(true);

    let clean = core.replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (!clean.includes(":")) clean += ":30001";

    const httpBase = `http://${clean}`;
    const wsBase = `ws://${clean}/ws`;

    try {
      const pairResp = await fetch(`${httpBase}/api/clients/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairingToken: code, name: nameInput.trim() || "手机", role: "display" }),
      });

      if (!pairResp.ok) {
        const err = await pairResp.json();
        throw new Error(err.error || "配对失败");
      }

      const { token } = await pairResp.json();
      setStore({ baseUrl: clean, name: nameInput.trim() || "手机", token, wsUrl: `${wsBase}?token=${token}` });
      rememberCoreAddress(clean);
      navigate(`/dashboard?ws=${encodeURIComponent(`${wsBase}?token=${token}`)}`);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "扫码配对失败，请手动输入");
      setPairing(false);
      setShowForm(true);
    }
  }

  async function doPair(e?: FormEvent) {
    e?.preventDefault();
    setErrMsg("");

    const code = codeInput.trim();
    const url = urlInput.trim();
    const name = nameInput.trim() || "手机";

    if (!code || code.length !== 6 || !/^\d{6}$/.test(code)) {
      setErrMsg("请输入 6 位数字配对码");
      return;
    }
    if (!url) {
      setErrMsg("请输入 Core 地址");
      return;
    }

    setPairing(true);
    let clean = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (!clean.includes(":")) clean += ":30001";

    const httpBase = `http://${clean}`;
    const wsBase = `ws://${clean}/ws`;

    try {
      const codeResp = await fetch(`${httpBase}/api/pairing-code`);
      if (!codeResp.ok) throw new Error("无法连接 Core");
      const { code: expectedCode } = await codeResp.json();

      if (code !== expectedCode) {
        setErrMsg(`配对码错误，当前配对码: ${expectedCode}`);
        setPairing(false);
        return;
      }

      const pairResp = await fetch(`${httpBase}/api/clients/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairingToken: code, name, role: "display" }),
      });

      if (!pairResp.ok) {
        const err = await pairResp.json();
        throw new Error(err.error || "配对失败");
      }

      const { token } = await pairResp.json();
      setStore({ baseUrl: clean, name, token, wsUrl: `${wsBase}?token=${token}` });
      rememberCoreAddress(clean);
      navigate(`/dashboard?ws=${encodeURIComponent(`${wsBase}?token=${token}`)}`);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "连接失败");
    } finally {
      setPairing(false);
    }
  }

  async function startCameraScan() {
    setErrMsg("");

    try {
      await tryQrScanner();
      return;
    } catch (e) {
      console.warn("[Display] Pairing: qr-scanner 启动失败，尝试原生扫码", e);
    }

    const plus = (window as any).plus;
    if (plus?.barcode) {
      startNativeBarcodeScan();
      return;
    }

    setErrMsg("无法打开摄像头，请使用手动输入");
    setShowForm(true);
  }

  async function tryQrScanner() {
    const hasCamera = await QrScanner.hasCamera();
    if (!hasCamera) {
      throw new Error("当前设备未检测到摄像头");
    }

    setScanning(true);
    await new Promise((r) => requestAnimationFrame(r));

    const video = videoRef.current;
    if (!video) {
      setScanning(false);
      throw new Error("视频元素未就绪");
    }

    const scanner = new QrScanner(
      video,
      (result) => {
        const params = extractPairingParams(result.data);
        if (params) {
          stopScan();
          playScanSound();
          setScanResult(params);
        } else {
          console.warn("[Display] Pairing: 二维码内容非有效配对 URL", result.data);
        }
      },
      {
        highlightScanRegion: true,
        highlightCodeOutline: true,
        preferredCamera: "environment",
        maxScansPerSecond: 5,
      }
    );

    scannerRef.current = scanner;
    await scanner.start();
  }

  function extractPairingParams(raw: string): { core: string; code: string } | null {
    try {
      const url = new URL(raw);
      let core = url.searchParams.get("core");
      let code = url.searchParams.get("code");
      if (core && code) return { core, code };
      if (url.hash.includes("?")) {
        const qs = url.hash.split("?")[1];
        const hp = new URLSearchParams(qs);
        core = hp.get("core");
        code = hp.get("code");
        if (core && code) return { core, code };
      }
    } catch {
      // raw 可能不是有效 URL
    }
    return null;
  }

  function stopScan() {
    if (scannerRef.current) {
      scannerRef.current.stop();
      scannerRef.current.destroy();
      scannerRef.current = null;
    }
    setScanning(false);
  }

  function startNativeBarcodeScan() {
    const plus = (window as any).plus;
    if (!plus?.barcode) return;

    setScanning(true);

    plus.barcode.scan(
      (result: any) => {
        console.log("[Display] Barcode: 扫码结果", result);
        const text = typeof result === "string" ? result : result?.result || result?.text || "";
        const params = text ? extractPairingParams(text) : null;
        if (params) {
          playScanSound();
          setScanning(false);
          setScanResult(params);
        } else {
          console.warn("[Display] Barcode: 非有效二维码 URL", text);
        }
      },
      (err: any) => {
        console.error("[Display] Barcode: 扫码失败", err);
        setScanning(false);
        setErrMsg("扫码失败，请使用手动输入");
        setShowForm(true);
      },
      {
        preferedCamera: "back",
        filters: ["QR"],
      }
    );
  }

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.destroy();
        scannerRef.current = null;
      }
    };
  }, []);

  function skipDemo() {
    navigate("/dashboard?demo=1");
  }

  async function startNetworkScan() {
    if (networkScanning) {
      scanAbortRef.current?.abort();
      setNetworkScanning(false);
      setScanProgress("");
      return;
    }
    setNetworkScanning(true);
    setScanProgress("准备扫描...");
    const ctrl = new AbortController();
    scanAbortRef.current = ctrl;
    try {
      const found = await scanLocalCores({
        history: getKnownCoreAddresses(),
        onProgress: (msg) => setScanProgress(msg),
        signal: ctrl.signal,
      });
      // 合并去重，历史优先
      const merged = [...coreOptions];
      for (const r of found) {
        if (!merged.find((m) => m.address === r.address)) {
          merged.push(r);
        }
      }
      setCoreOptions(merged);
      if (found.length > 0 && !urlInput) {
        setUrlInput(found[0].address);
      }
    } finally {
      setNetworkScanning(false);
      scanAbortRef.current = null;
      setTimeout(() => setScanProgress(""), 2000);
    }
  }

  function confirmScan() {
    if (!scanResult) return;
    const { core, code } = scanResult;
    setScanResult(null);
    setUrlInput(core);
    setCodeInput(code);
    autoPair(core, code);
  }

  function cancelScan() {
    setScanResult(null);
    // 返回扫码界面重新扫
    startCameraScan();
  }

  return (
    <div className="pairing-screen">
      <img className="plogo" src="./icon.png" alt="Sideloom" />
      <h1 className="ptitle">Sideloom Display</h1>
      <p className="psub">连接电脑上的 Core 服务，<br />将本设备变成待办清单展示屏</p>

      {scanning ? (
        <div className="scan-container">
          <video ref={videoRef} className="scan-video" playsInline autoPlay muted />
          <p className="scan-hint">将二维码放入框内自动识别</p>
          <button className="btn" onClick={stopScan}>取消扫码</button>
        </div>
      ) : (
        <>
          {!showForm && (
            <div className="pair-actions">
              <button className="btn accent scan-btn" onClick={startCameraScan}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
                扫码连接
              </button>
              <button className="btn" onClick={() => setShowForm(true)}>
                手动输入
              </button>
              {!pairing && (
                <button className="btn btn-demo" onClick={skipDemo}>
                  跳过配对 · 查看演示
                </button>
              )}
            </div>
          )}

          {showForm && (
            <form onSubmit={doPair} className="pair-form">
              <button
                type="button"
                className="pair-form-back"
                onClick={() => setShowForm(false)}
              >
                ← 返回
              </button>
              <div className="pair-form-hint">
                <span className="pair-form-hint-icon" aria-hidden="true">💡</span>
                <span>在 Obsidian → Sideloom 面板，点击「扫码连接」查看 Core 地址与配对码</span>
              </div>
              <label>
                <span>配对码</span>
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="输入 6 位数字…"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  spellCheck={false}
                />
                <small className="pair-form-tip">Obsidian 插件「扫码连接」弹窗中显示</small>
              </label>
              <label>
                <span>Core 地址</span>
                <div className="pair-core-input-row">
                  {coreOptions.length > 0 ? (
                    <select
                      className="pair-core-select"
                      value={coreOptions.find((o) => o.address === urlInput) ? urlInput : ""}
                      onChange={(e) => {
                        if (e.target.value === "__manual__") {
                          setUrlInput("");
                        } else {
                          setUrlInput(e.target.value);
                        }
                      }}
                    >
                      <option value="">— 请选择或输入 —</option>
                      {coreOptions.map((o) => (
                        <option key={o.address} value={o.address}>
                          {o.address} {o.source === "history" ? "· 历史" : "· 新发现"}
                        </option>
                      ))}
                      <option value="__manual__">手动输入...</option>
                    </select>
                  ) : null}
                  <button
                    type="button"
                    className="pair-scan-btn"
                    onClick={startNetworkScan}
                    disabled={false}
                    title={networkScanning ? "点击取消" : "扫描局域网"}
                  >
                    {networkScanning ? "✕" : "🔍"}
                  </button>
                </div>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="192.168.1.x:30001"
                  autoComplete="url"
                  spellCheck={false}
                />
                <small className="pair-form-tip">
                  {networkScanning
                    ? scanProgress || "扫描中..."
                    : scanProgress || "电脑局域网 IP + 端口（默认 30001），可点 🔍 自动扫描"}
                </small>
              </label>
              <label>
                <span>设备名称</span>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="客厅手机"
                  maxLength={20}
                  autoComplete="name"
                />
                <small className="pair-form-tip">已自动识别本机型号，可修改</small>
              </label>
              <button type="submit" className="btn accent btn-connect" disabled={pairing}>
                {pairing ? "连接中…" : "连接 Core"}
              </button>
            </form>
          )}
        </>
      )}

      {errMsg && <div className="err" aria-live="polite">{errMsg}</div>}

      {scanResult && (
        <div className="scan-confirm-overlay" onClick={cancelScan}>
          <div className="scan-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="scan-confirm-icon">✓</div>
            <h3 className="scan-confirm-title">扫码成功</h3>
            <div className="scan-confirm-info">
              <div className="scan-confirm-row">
                <span className="scan-confirm-label">Core 地址</span>
                <span className="scan-confirm-value">{scanResult.core}</span>
              </div>
              <div className="scan-confirm-row">
                <span className="scan-confirm-label">配对码</span>
                <span className="scan-confirm-value scan-confirm-code">{scanResult.code}</span>
              </div>
            </div>
            <div className="scan-confirm-actions">
              <button className="btn" onClick={cancelScan}>重新扫描</button>
              <button className="btn accent" onClick={confirmScan}>确认连接</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}