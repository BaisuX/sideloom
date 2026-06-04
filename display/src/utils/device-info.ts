// 设备默认名称推断
// 优先级：APK 原生型号 → UA 解析（设备 + 浏览器）→ 兜底

const WEBVIEW_PATTERNS = /^(wv|WebView|WebView\.sw|K|KONA|android|Android)$/i;

function getPlus(): any {
  return typeof window !== "undefined" ? (window as any).plus : undefined;
}

/** 解析 User Agent 获取设备型号 */
function parseDevice(ua: string): string | null {
  // iPhone / iPad
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";

  // Android: 形如 "Linux; Android 13; MI 10 Build/..."
  // 部分设备 Build/ 前无分号分隔（如 "Android 15; 23013RK75C Build/AQ3A..."），
  // 因此以 Build/ 为锚点直接捕获模型名，而非依赖分号。
  const androidMatch = ua.match(/Android[^;]*;\s*(.+?)\s+Build\//i);
  if (androidMatch) {
    const model = androidMatch[1].trim();
    if (model && !WEBVIEW_PATTERNS.test(model)) return model;
  }
  // Android 13+ 隐藏机型时兜底
  if (/Android/i.test(ua)) return "Android";

  // 桌面平台
  if (/Macintosh/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows PC";
  if (/Linux/i.test(ua)) return "Linux PC";

  return null;
}

/** 解析 User Agent 获取浏览器名（顺序敏感，先专有后通用） */
function parseBrowser(ua: string): string | null {
  // 国内/嵌入式 WebView 优先
  if (/MicroMessenger/i.test(ua)) return "微信";
  if (/QQBrowser/i.test(ua)) return "QQ 浏览器";
  if (/UCBrowser/i.test(ua)) return "UC";
  if (/SamsungBrowser/i.test(ua)) return "Samsung";
  if (/MiuiBrowser/i.test(ua)) return "小米浏览器";
  if (/HuaweiBrowser/i.test(ua)) return "华为浏览器";

  // Chromium 系
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return "Opera";
  if (/Vivaldi/i.test(ua)) return "Vivaldi";
  if (/Brave/i.test(ua)) return "Brave";

  // 主流浏览器
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Chrome\//i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua)) return "Safari";

  return null;
}

/** 获取设备默认名称 */
export function getDeviceDefaultName(): string {
  // 1) APK 原生 API（直接返回真实设备型号，不附加浏览器）
  const plus = getPlus();
  if (plus?.device?.model) {
    try {
      const model = plus.device.model;
      const vendor = plus.device.vendor;
      console.log("[Display] DeviceInfo: 使用 plus.device", { vendor, model });
      if (model && model.trim()) {
        if (vendor && vendor.trim() && !model.toLowerCase().includes(vendor.toLowerCase())) {
          return `${vendor} ${model}`;
        }
        return model;
      }
    } catch (e) {
      console.warn("[Display] DeviceInfo: 读取 plus.device 失败", e);
    }
  }

  // 2) UA 解析：设备 + 浏览器
  if (typeof navigator !== "undefined" && navigator.userAgent) {
    const ua = navigator.userAgent;
    const device = parseDevice(ua);
    const browser = parseBrowser(ua);
    console.log("[Display] DeviceInfo: UA 解析", { device, browser, ua });
    if (device && browser) return `${device} · ${browser}`;
    if (device) return device;
    if (browser) return browser;
  }

  // 3) 兜底
  console.log("[Display] DeviceInfo: 走到兜底");
  return "我的设备";
}

/** 注册 plusready 回调，在 APK 环境下异步获取设备名称 */
export function onDeviceNameReady(callback: (name: string) => void): void {
  const plus = getPlus();
  if (!plus) {
    callback(getDeviceDefaultName());
    return;
  }
  // 如果 plus.device 已经就绪，直接回调
  if (plus.device?.model) {
    callback(getDeviceDefaultName());
    return;
  }
  // 否则等 plusready
  const handler = () => {
    callback(getDeviceDefaultName());
  };
  document.addEventListener("plusready", handler, { once: true });
}
