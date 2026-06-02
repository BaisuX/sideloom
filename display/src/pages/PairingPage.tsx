import { useState, useEffect, FormEvent, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import QrScanner from "qr-scanner";
import { getStore, setStore } from "../utils";
import { getKnownCoreAddresses, rememberCoreAddress } from "../utils/store";
import { scanLocalCores, type ScanResult } from "../utils/network-scan";
import { getDeviceDefaultName, onDeviceNameReady } from "../utils/device-info";
import { useLongPress } from "../hooks/useLongPress";
import { openDebugPanel, recordDebug } from "../utils/debug";
import "./PairingPage.css";

function parseHostPort(input: string): { host: string; port: string } {
  const clean = input.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const parts = clean.split(":");
  return { host: parts[0] || "", port: parts[1] || "30001" };
}

function friendlyError(e: unknown): string {
  if (e instanceof Error) {
    if (e.message === "Failed to fetch" || e.message.includes("NetworkError")) {
      return "无法连接到 Core，请检查地址是否正确、Core 是否已启动";
    }
    return e.message;
  }
  return String(e);
}

function joinHostPort(host: string, port: string): string {
  if (!host) return "";
  return port && port !== "30001" ? `${host}:${port}` : host;
}

function resolveDeviceName(): Promise<string> {
  return new Promise((resolve) => {
    onDeviceNameReady(resolve);
  });
}

function buildCleanAddress(host: string, port: string): string {
  const h = host.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const p = port.trim() || "30001";
  return `${h}:${p}`;
}

export function PairingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [codeInput, setCodeInput] = useState("");
  const [hostInput, setHostInput] = useState("");
  const [portInput, setPortInput] = useState("30001");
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
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const scanAbortRef = useRef<AbortController | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const logoRef = useRef<HTMLImageElement>(null);
  const openDebug = useCallback(() => openDebugPanel(), []);
  useLongPress(logoRef, 3000, openDebug);

  const urlInput = joinHostPort(hostInput, portInput);

  function setUrlFromAddress(address: string) {
    const first = address.split(",")[0];
    const { host, port } = parseHostPort(first);
    setHostInput(host);
    setPortInput(port);
  }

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
    if (store.baseUrl) {
      setUrlFromAddress(store.baseUrl as string);
    }

    onDeviceNameReady((name) => {
      setNameInput(name);
    });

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
      setUrlFromAddress(coreParam);
      setCodeInput(codeParam);
      autoPair(coreParam, codeParam);
    }
  }, []);

  async function autoPair(core: string, code: string) {
    setErrMsg("");
    setPairing(true);

    const deviceName = (await resolveDeviceName()).trim() || "手机";

    const clean = await probeBestCore(core);
    if (!clean) {
      setErrMsg("无法连接到 Core，请检查电脑与手机是否在同一网络");
      setPairing(false);
      return;
    }

    const httpBase = `http://${clean}`;
    const wsBase = `ws://${clean}/ws`;

    try {
      const pairResp = await fetch(`${httpBase}/api/clients/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairingToken: code, name: deviceName, role: "display" }),
      });

      if (!pairResp.ok) {
        const err = await pairResp.json();
        throw new Error(err.error || "配对失败");
      }

      const { token } = await pairResp.json();
      setStore({ baseUrl: clean, name: deviceName, token, wsUrl: `${wsBase}?token=${token}` });
      rememberCoreAddress(clean);
      navigate(`/dashboard?ws=${encodeURIComponent(`${wsBase}?token=${token}`)}`);
    } catch (e) {
      setErrMsg(friendlyError(e));
      setPairing(false);
    }
  }

  async function probeBestCore(core: string): Promise<string | null> {
    const candidates = core.split(",").map((c) => {
      let clean = c.replace(/^https?:\/\//, "").replace(/\/$/, "").trim();
      if (!clean.includes(":")) clean += ":30001";
      return clean;
    }).filter(Boolean);

    if (candidates.length === 0) return null;

    if (candidates.length === 1) {
      try {
        const resp = await fetch(`http://${candidates[0]}/api/pairing-code`);
        if (resp.ok) return candidates[0];
      } catch { /* ignore */ }
      return null;
    }

    // Concurrent probe: race all candidates
    const results = await Promise.allSettled(
      candidates.map(async (addr) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3000);
        try {
          const resp = await fetch(`http://${addr}/api/pairing-code`, { signal: ctrl.signal });
          if (resp.ok) return addr;
        } catch { /* ignore */ }
        finally { clearTimeout(timer); }
        throw new Error("unreachable");
      })
    );

    for (const r of results) {
      if (r.status === "fulfilled" && r.value) return r.value;
    }
    return null;
  }

  async function doPair(e?: FormEvent) {
    e?.preventDefault();
    setErrMsg("");

    const code = codeInput.trim();
    const name = nameInput.trim() || "手机";
    const clean = buildCleanAddress(hostInput, portInput);

    if (!code || code.length !== 6 || !/^\d{6}$/.test(code)) {
      setErrMsg("请输入 6 位数字配对码");
      return;
    }
    if (!hostInput.trim()) {
      setErrMsg("请输入 Core IP 地址");
      return;
    }

    setPairing(true);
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
      setErrMsg(friendlyError(e));
    } finally {
      setPairing(false);
    }
  }

  async function startCameraScan() {
    setErrMsg("");

    try {
      await tryQrScanner();
      return;
    } catch (e: any) {
      const msg = e?.message || String(e);
      console.warn("[Display] Pairing: qr-scanner 启动失败", msg);
    }

    const plus = (window as any).plus;
    if (plus?.barcode) {
      startNativeBarcodeScan();
      return;
    }

    setErrMsg("摄像头不可用，请使用手动输入（模拟器需 HTTPS）");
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

    let fellBack = false;
    const scanner = new QrScanner(
      video,
      (result) => {
        if (fellBack) return;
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
        onDecodeError: (err) => {
          if (fellBack) return;
          const msg = err instanceof Error ? err.message : String(err);
          // "No QR code found" 是 qr-scanner 内部对未识别二维码的约定常量，
          // 属于正常扫描 miss，不是引擎失败。qr-scanner 默认 _onDecodeError
          // 也会过滤这个值（qr-scanner.min.js `_onDecodeError(a){a!==e.NO_QR_CODE_FOUND&&console.log(a)}`）。
          if (msg === QrScanner.NO_QR_CODE_FOUND) return;
          const plus = (window as any).plus;
          if (!plus?.barcode) return;
          fellBack = true;
          console.warn(
            "[Display] Pairing: qr-scanner 引擎失败，fallback plus.barcode",
            msg
          );
          recordDebug("warn", "console", `qr-scanner 引擎失败: ${msg}，fallback plus.barcode`);
          if (scannerRef.current) {
            try {
              scannerRef.current.stop();
              scannerRef.current.destroy();
            } catch {
              /* noop */
            }
            scannerRef.current = null;
          }
          setScanning(false);
          setErrMsg("扫码引擎不可用，正在切换到系统扫码…");
          setTimeout(() => startNativeBarcodeScan(), 300);
        },
      }
    );

    scannerRef.current = scanner;
    try {
      await scanner.start();
    } catch (e: any) {
      stopScan();
      throw new Error(e?.message || "摄像头启动失败");
    }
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

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleClick);
    }
    return () => document.removeEventListener("mousedown", handleClick);
  }, [dropdownOpen]);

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
      const merged = [...coreOptions];
      for (const r of found) {
        if (!merged.find((m) => m.address === r.address)) {
          merged.push(r);
        }
      }
      setCoreOptions(merged);
      if (found.length > 0 && !hostInput) {
        setUrlFromAddress(found[0].address);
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
    setUrlFromAddress(core);
    setCodeInput(code);
    autoPair(core, code);
  }

  function cancelScan() {
    setScanResult(null);
    startCameraScan();
  }

  return (
    <div className="pairing-screen">
      <img className="plogo" ref={logoRef} src="./icon.png" alt="Sideloom" />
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
              <fieldset className="pair-core-fieldset">
                <legend>Core 地址</legend>
                <div className="pair-core-input-row">
                  {coreOptions.length > 0 ? (
                    <div className="pair-core-dropdown" ref={dropdownRef}>
                      <button
                        type="button"
                        className="pair-core-select"
                        onClick={() => setDropdownOpen(!dropdownOpen)}
                      >
                        <span className="pair-core-select-text">
                          {(() => {
                            const sel = coreOptions.find((o) => o.address === urlInput);
                            if (sel) return `${sel.address} ${sel.source === "history" ? "· 历史" : "· 新发现"}`;
                            if (!hostInput) return "— 请选择或输入 —";
                            return urlInput;
                          })()}
                        </span>
                        <svg className={`pair-core-arrow ${dropdownOpen ? "open" : ""}`} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                      </button>
                      {dropdownOpen && (
                        <ul className="pair-core-menu">
                          {coreOptions.map((o) => (
                            <li
                              key={o.address}
                              className={`pair-core-option ${o.address === urlInput ? "selected" : ""}`}
                              onClick={() => {
                                setUrlFromAddress(o.address);
                                setDropdownOpen(false);
                              }}
                            >
                              {o.address} <span className="pair-core-option-tag">{o.source === "history" ? "· 历史" : "· 新发现"}</span>
                            </li>
                          ))}
                          <li
                            className="pair-core-option pair-core-option-manual"
                            onClick={() => {
                              setHostInput("");
                              setPortInput("30001");
                              setDropdownOpen(false);
                            }}
                          >
                            手动输入...
                          </li>
                        </ul>
                      )}
                    </div>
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
                <div className="pair-ip-port-row">
                  <input
                    type="text"
                    className="pair-ip-input"
                    value={hostInput}
                    onChange={(e) => setHostInput(e.target.value)}
                    placeholder="IP 地址"
                    autoComplete="url"
                    spellCheck={false}
                  />
                  <span className="pair-colon">:</span>
                  <input
                    type="text"
                    className="pair-port-input"
                    value={portInput}
                    onChange={(e) => setPortInput(e.target.value)}
                    placeholder="端口"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
                <small className="pair-form-tip">
                  {networkScanning
                    ? scanProgress || "扫描中..."
                    : scanProgress || "电脑局域网 IP + 端口（默认 30001），可点 🔍 自动扫描"}
                </small>
              </fieldset>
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
              <div className="scan-confirm-row scan-confirm-row-addresses">
                <span className="scan-confirm-label">Core 地址</span>
                <span className="scan-confirm-value">
                  {scanResult.core.split(",").map((addr, i) => (
                    <div key={i} className="scan-confirm-addr">{addr.trim()}</div>
                  ))}
                </span>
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
