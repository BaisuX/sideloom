// 设备默认名称推断
// 优先级：APK 原生型号 → UA 解析 → 平台粗略名 → "我的设备"

function getPlus(): any {
  return typeof window !== "undefined" ? (window as any).plus : undefined;
}

/** 解析 User Agent 获取设备型号 */
function parseUA(ua: string): string | null {
  // iPhone / iPad
  const iphoneMatch = ua.match(/iPhone/i);
  if (iphoneMatch) return "iPhone";
  const ipadMatch = ua.match(/iPad/i);
  if (ipadMatch) return "iPad";

  // Android: 形如 "Linux; Android 13; MI 10 Build/..."
  const androidMatch = ua.match(/Android[^;]*;\s*[^;]*;\s*([^;)/]+?)(?:\s+Build|[);])/i);
  if (androidMatch) {
    const model = androidMatch[1].trim();
    if (model && model !== "K") return model;
  }

  // 桌面平台
  if (/Macintosh/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows PC";
  if (/Linux/i.test(ua)) return "Linux PC";

  return null;
}

/** 获取设备默认名称 */
export function getDeviceDefaultName(): string {
  // 1) APK 原生 API
  const plus = getPlus();
  if (plus?.device?.model) {
    try {
      const model = plus.device.model;
      const vendor = plus.device.vendor;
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

  // 2) UA 解析
  if (typeof navigator !== "undefined" && navigator.userAgent) {
    const fromUA = parseUA(navigator.userAgent);
    if (fromUA) return fromUA;
  }

  // 3) 兜底
  return "我的设备";
}
