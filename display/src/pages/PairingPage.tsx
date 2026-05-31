import { useState, useEffect, FormEvent, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getStore, setStore } from "../utils";
import "./PairingPage.css";

export function PairingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [pairingCode, setPairingCode] = useState("------");
  const [codeInput, setCodeInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [nameInput, setNameInput] = useState("客厅手机");
  const [pairing, setPairing] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const [scanning, setScanning] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const store = getStore();
    if (store.baseUrl) setUrlInput(store.baseUrl as string);
    if (store.name) setNameInput(store.name as string);

    let coreParam = searchParams.get("core");
    let codeParam = searchParams.get("code");
    let pairFlag = searchParams.get("pair");

    if (!coreParam || !codeParam) {
      const params = new URLSearchParams(window.location.search);
      coreParam = coreParam || params.get("core");
      codeParam = codeParam || params.get("code");
      pairFlag = pairFlag || params.get("pair");
    }

    if (coreParam && codeParam && pairFlag === "1") {
      // QR code auto-pairing
      setUrlInput(coreParam);
      setCodeInput(codeParam);
      autoPair(coreParam, codeParam);
    } else {
      autoDetect();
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
      navigate(`/dashboard?ws=${encodeURIComponent(`${wsBase}?token=${token}`)}`);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "扫码配对失败，请手动输入");
      setPairing(false);
      setShowForm(true);
    }
  }

  async function autoDetect() {
    for (const host of ["127.0.0.1", "localhost"]) {
      try {
        const resp = await fetch(`http://${host}:30001/api/pairing-code`);
        if (resp.ok) {
          const { code } = await resp.json();
          setPairingCode(code);
          if (!urlInput) setUrlInput(`${host}:30001`);
          return;
        }
      } catch (e) { console.error("[Display] Pairing: 自动检测 Core 失败", e); }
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
      setPairingCode(expectedCode);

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
      navigate(`/dashboard?ws=${encodeURIComponent(`${wsBase}?token=${token}`)}`);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "连接失败");
    } finally {
      setPairing(false);
    }
  }

  async function startCameraScan() {
    if (!("BarcodeDetector" in window)) {
      setErrMsg("此浏览器不支持摄像头扫码，请手动输入或使用系统相机扫码");
      setShowForm(true);
      return;
    }

    setScanning(true);
    setErrMsg("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });

      const video = videoRef.current;
      if (!video) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = stream;
      await video.play();

      const detector = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
      let stopped = false;

      const scanLoop = async () => {
        if (stopped || !video || video.readyState < 2) {
          if (!stopped) requestAnimationFrame(scanLoop);
          return;
        }
        try {
          const barcodes = await detector.detect(video);
          if (barcodes.length > 0 && !stopped) {
            const url = new URL(barcodes[0].rawValue);
            const core = url.searchParams.get("core");
            const code = url.searchParams.get("code");
            if (core && code) {
              stopScan(stream);
              setScanning(false);
              setUrlInput(core);
              setCodeInput(code);
              autoPair(core, code);
              return;
            }
          }
        } catch (e) { /* retry */ }
        if (!stopped) requestAnimationFrame(scanLoop);
      };
      scanLoop();

      video.addEventListener("loadeddata", () => {
        // ensure scan loop continues after video is ready
      });
    } catch (e) {
      setScanning(false);
      setErrMsg("无法打开摄像头，请检查权限设置");
      setShowForm(true);
    }
  }

  function stopScan(stream: MediaStream) {
    stream.getTracks().forEach((t) => t.stop());
    const video = videoRef.current;
    if (video) video.srcObject = null;
  }

  function skipDemo() {
    navigate("/dashboard?demo=1");
  }

  return (
    <div className="pairing-screen">
      <div className="plogo" aria-hidden="true">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
          <line x1="12" y1="18" x2="12" y2="18.01"/>
        </svg>
      </div>
      <h1 className="ptitle">Sideloom Display</h1>
      <p className="psub">连接电脑上的 Core 服务，<br />将本设备变成待办清单展示屏</p>

      {scanning ? (
        <div className="scan-container">
          <video ref={videoRef} className="scan-video" playsInline autoPlay />
          <p className="scan-hint">将二维码放入框内自动识别</p>
          <button className="btn" onClick={() => window.location.reload()}>取消</button>
        </div>
      ) : (
        <>
          <div className="code-show">{pairingCode}</div>
          <p className="code-label">Core 配对码（电脑终端查看）</p>

          <div className="pair-actions">
            <button className="btn accent scan-btn" onClick={startCameraScan}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
              扫码连接
            </button>
            <button className="btn" onClick={() => setShowForm((v) => !v)}>
              {showForm ? "收起" : "手动输入"}
            </button>
          </div>

          {showForm && (
            <form onSubmit={doPair} className="pair-form">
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
              </label>
              <label>
                <span>Core 地址</span>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="192.168.1.x:30001"
                  autoComplete="url"
                  spellCheck={false}
                />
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
              </label>
              <button type="submit" className="btn accent btn-connect" disabled={pairing}>
                {pairing ? "连接中…" : "连接 Core"}
              </button>
            </form>
          )}
        </>
      )}

      {errMsg && <div className="err" aria-live="polite">{errMsg}</div>}

      {!scanning && !pairing && (
        <button className="btn btn-demo" onClick={skipDemo}>
          跳过配对 · 查看演示
        </button>
      )}
    </div>
  );
}