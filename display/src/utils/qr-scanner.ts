import jsQR from "jsqr";

export type ScanStrategy = "webcam" | "native-barcode" | "camera-photo" | "manual";

export interface ScanCallbacks {
  onResult: (data: string) => void;
  onError: (msg: string) => void;
}

let cachedStrategy: ScanStrategy | null = null;

function getPlus(): any {
  return typeof window !== "undefined" ? (window as any).plus : undefined;
}

function canUseWebcam(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

function waitForPlusReady(timeoutMs = 800): Promise<any> {
  const plus = getPlus();
  if (plus) return Promise.resolve(plus);

  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      document.removeEventListener("plusready", handler);
      resolve(getPlus());
    }, timeoutMs);

    function handler() {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(getPlus());
    }

    document.addEventListener("plusready", handler, { once: true });
  });
}

function logCapabilities(prefix: string) {
  const plus = getPlus();
  console.log(`[QR] ${prefix}`, {
    protocol: location.protocol,
    isSecureContext: window.isSecureContext,
    hasGetUserMedia: canUseWebcam(),
    hasPlus: !!plus,
    hasBarcode: !!plus?.barcode,
    hasCamera: !!plus?.camera,
    ua: navigator.userAgent,
  });
}

export function detectStrategy(): ScanStrategy {
  if (cachedStrategy !== null) return cachedStrategy;

  const plus = getPlus();
  if (canUseWebcam()) {
    cachedStrategy = "webcam";
  } else if (plus?.barcode) {
    cachedStrategy = "native-barcode";
  } else if (plus?.camera) {
    cachedStrategy = "camera-photo";
  } else {
    cachedStrategy = "manual";
  }

  return cachedStrategy;
}

export function downgradeStrategy() {
  if (cachedStrategy === "native-barcode") {
    cachedStrategy = "camera-photo";
    console.warn("[QR] 策略降级: native-barcode → camera-photo");
  } else if (cachedStrategy === "camera-photo") {
    cachedStrategy = "manual";
    console.warn("[QR] 策略降级: camera-photo → manual");
  }
}

export function resetStrategyCache() {
  cachedStrategy = null;
}

async function scanViaWebcam(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  cb: ScanCallbacks,
  signal: AbortSignal,
) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 640 } },
    audio: false,
  });

  if (signal.aborted) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }

  video.srcObject = stream;
  await video.play();

  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 640;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    stream.getTracks().forEach((t) => t.stop());
    cb.onError("Canvas 上下文不可用");
    return;
  }

  let lastDecode = 0;
  const DECODE_INTERVAL = 200;

  function tick() {
    if (signal.aborted) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const now = Date.now();
    if (now - lastDecode < DECODE_INTERVAL) {
      requestAnimationFrame(tick);
      return;
    }
    lastDecode = now;

    if (video.readyState < 2) {
      requestAnimationFrame(tick);
      return;
    }

    canvas.width = video.videoWidth || canvas.width;
    canvas.height = video.videoHeight || canvas.height;
    ctx!.drawImage(video, 0, 0, canvas.width, canvas.height);

    const frame = ctx!.getImageData(0, 0, canvas.width, canvas.height);
    const result = jsQR(frame.data, frame.width, frame.height, {
      inversionAttempts: "dontInvert",
    });

    if (result) {
      stream.getTracks().forEach((t) => t.stop());
      cb.onResult(result.data);
      return;
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

function scanViaNativeBarcode(cb: ScanCallbacks) {
  const plus = getPlus();
  if (!plus?.barcode) {
    cb.onError("原生扫码不可用");
    return;
  }

  let settled = false;
  const NATIVE_TIMEOUT = 5000;

  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    cb.onError("native-barcode-timeout");
  }, NATIVE_TIMEOUT);

  function done() {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
  }

  plus.barcode.scan(
    (result: any) => {
      done();
      const text = typeof result === "string" ? result : result?.result || result?.text || "";
      if (text) {
        cb.onResult(text);
      } else {
        cb.onError("未识别到二维码");
      }
    },
    (err: any) => {
      done();
      const msg = err?.message || String(err) || "扫码失败";
      if (msg.includes("cancel") || msg.includes("Cancel")) {
        cb.onError("扫码已取消");
        return;
      }
      cb.onError(msg);
    },
    {
      preferedCamera: "back",
      filters: ["QR"],
    },
  );
}

function scanViaCameraPhoto(canvas: HTMLCanvasElement, cb: ScanCallbacks) {
  const plus = getPlus();
  if (!plus?.camera) {
    cb.onError("相机不可用");
    return;
  }

  const camera = plus.camera.getCamera();
  camera.captureImage(
    (filePath: string) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        let w = img.width;
        let h = img.height;
        if (w > maxW) {
          h = Math.round(h * (maxW / w));
          w = maxW;
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          cb.onError("Canvas 上下文不可用");
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const frame = ctx.getImageData(0, 0, w, h);
        const result = jsQR(frame.data, frame.width, frame.height, {
          inversionAttempts: "dontInvert",
        });
        if (result) {
          cb.onResult(result.data);
        } else {
          cb.onError("未识别到二维码，请重试");
        }
      };
      img.onerror = () => cb.onError("图片加载失败");
      img.src = filePath;
    },
    (err: any) => {
      const msg = err?.message || String(err) || "拍照失败";
      if (msg.includes("cancel") || msg.includes("Cancel")) {
        cb.onError("扫码已取消");
        return;
      }
      cb.onError(msg);
    },
    { filename: "_sl_scan.jpg", index: 2 },
  );
}

export interface StartScanOptions extends ScanCallbacks {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  onStrategyChange?: (strategy: ScanStrategy) => void;
}

export function startScan(opts: StartScanOptions): { abort: () => void } {
  const ctrl = new AbortController();

  function emitResult(data: string) {
    if (ctrl.signal.aborted) return;
    opts.onResult(data);
  }

  function emitError(msg: string) {
    if (ctrl.signal.aborted) return;
    opts.onError(msg);
  }

  function setStrategy(strategy: ScanStrategy) {
    cachedStrategy = strategy;
    opts.onStrategyChange?.(strategy);
    console.log("[QR] 使用扫码策略", strategy);
  }

  function failManual(msg: string) {
    setStrategy("manual");
    emitError(msg || "当前设备不支持扫码，请使用手动输入");
  }

  function tryCameraPhoto(lastError: string) {
    if (ctrl.signal.aborted) return;
    const plus = getPlus();
    if (!plus?.camera) {
      failManual(lastError || "当前设备不支持扫码，请使用手动输入");
      return;
    }

    setStrategy("camera-photo");
    scanViaCameraPhoto(opts.canvas, {
      onResult: emitResult,
      onError: (errMsg) => failManual(errMsg),
    });
  }

  function tryNativeBarcode(lastError: string) {
    if (ctrl.signal.aborted) return;
    const plus = getPlus();
    if (!plus?.barcode) {
      tryCameraPhoto(lastError);
      return;
    }

    setStrategy("native-barcode");
    scanViaNativeBarcode({
      onResult: emitResult,
      onError: (msg) => {
        if (msg === "扫码已取消") {
          failManual(msg);
          return;
        }
        if (msg === "native-barcode-timeout") {
          console.warn("[QR] native-barcode 超时，降级 camera-photo");
          tryCameraPhoto("原生扫码启动超时");
          return;
        }
        tryCameraPhoto(msg);
      },
    });
  }

  function tryWebcam() {
    if (ctrl.signal.aborted) return;
    if (!canUseWebcam()) {
      tryNativeBarcode("WebView 摄像头预览不可用");
      return;
    }

    setStrategy("webcam");
    void scanViaWebcam(opts.video, opts.canvas, { onResult: emitResult, onError: emitError }, ctrl.signal).catch((err) => {
      if (ctrl.signal.aborted) return;
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      console.warn("[QR] webcam 失败，降级 native-barcode", msg);
      tryNativeBarcode(msg);
    });
  }

  void (async () => {
    logCapabilities("启动扫码前能力");
    if (!getPlus()) {
      await waitForPlusReady();
      logCapabilities("plusready 等待后能力");
    }
    tryWebcam();
  })();

  return { abort: () => ctrl.abort() };
}
