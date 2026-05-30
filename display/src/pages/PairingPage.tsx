import { useState, useEffect, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { getStore, setStore } from "../utils";
import "./PairingPage.css";

export function PairingPage() {
  const [pairingCode, setPairingCode] = useState("------");
  const [codeInput, setCodeInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [nameInput, setNameInput] = useState("客厅手机");
  const [pairing, setPairing] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const store = getStore();
    if (store.baseUrl) setUrlInput(store.baseUrl as string);
    if (store.name) setNameInput(store.name as string);
    autoDetect();
  }, []);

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

      <div className="code-show">{pairingCode}</div>
      <p className="code-label">Core 配对码（电脑终端查看）</p>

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

      {errMsg && <div className="err" aria-live="polite">{errMsg}</div>}

      <button className="btn btn-demo" onClick={skipDemo}>
        跳过配对 · 查看演示
      </button>
    </div>
  );
}