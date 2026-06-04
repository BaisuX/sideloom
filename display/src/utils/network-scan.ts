// 局域网 Core 扫描工具
// 只扫描当前手机 IP 所在的 /24 网段，例如 192.168.10.123 -> 192.168.10.*。

export function combinedAbortSignal(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (typeof AbortSignal.any === "function") return AbortSignal.any([a, b]);
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  a.addEventListener("abort", onAbort, { once: true });
  b.addEventListener("abort", onAbort, { once: true });
  if (a.aborted || b.aborted) ctrl.abort();
  return ctrl.signal;
}

export interface ScanResult {
  host: string;       // "192.168.31.40"
  port: number;       // 30001
  address: string;    // "192.168.31.40:30001"
  source: "history" | "current-subnet";
}

const DEFAULT_PORT = 30001;
const FETCH_TIMEOUT_MS = 400;
const CONCURRENT_LIMIT = 40;

function getPlus(): any {
  return typeof window !== "undefined" ? (window as any).plus : undefined;
}

/** 在 APK 环境下获取本机当前 Wi-Fi IP */
export function getLocalIP(): string | null {
  const plus = getPlus();
  if (!plus?.networkinfo?.getCurrentType) return null;
  try {
    // HBuilderX 5+ API
    const ip = plus.networkinfo.getCurrentIp?.() || null;
    return typeof ip === "string" && ip.length > 0 ? ip : null;
  } catch (e) {
    console.warn("[Display] NetworkScan: 获取本机 IP 失败", e);
    return null;
  }
}

/** 从 IP 提取网段，如 "192.168.31.40" → "192.168.31" */
export function subnetOf(ip: string): string | null {
  const m = ip.match(/^(\d+\.\d+\.\d+)\.\d+$/);
  return m ? m[1] : null;
}

/** 单次探测某地址是否为 Sideloom Core */
async function probe(host: string, port: number, signal: AbortSignal): Promise<boolean> {
  (signal as any).silent = true;
  try {
    const resp = await fetch(`http://${host}:${port}/api/pairing-code`, {
      method: "GET",
      signal,
      mode: "cors",
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    return typeof data?.code === "string";
  } catch {
    return false;
  }
}

/** 并发扫描一组主机 */
async function scanHosts(
  hosts: string[],
  port: number,
  onFound: (host: string) => void,
  signal: AbortSignal,
  stopOnFirst = false
): Promise<void> {
  const queue = [...hosts];
  const workers: Promise<void>[] = [];
  for (let i = 0; i < CONCURRENT_LIMIT; i++) {
    workers.push(
      (async () => {
        while (queue.length > 0 && !signal.aborted) {
          const host = queue.shift();
          if (!host) break;
          const ctrl = new AbortController();
          const inner = combinedAbortSignal(ctrl.signal, signal);
          (inner as any).silent = true;
          const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
          try {
            if (await probe(host, port, inner)) {
              onFound(host);
              if (stopOnFirst) {
                signal.dispatchEvent(new Event("abort"));
                return;
              }
            }
          } finally {
            clearTimeout(timer);
          }
        }
      })()
    );
  }
  await Promise.all(workers);
}

/** 全量扫描：返回所有发现的 Core 地址 */
export async function scanLocalCores(opts?: {
  port?: number;
  history?: string[];
  onProgress?: (msg: string) => void;
  signal?: AbortSignal;
  stopOnFirst?: boolean;
}): Promise<ScanResult[]> {
  const port = opts?.port ?? DEFAULT_PORT;
  const externalSignal = opts?.signal ?? new AbortController().signal;
  const stopOnFirst = opts?.stopOnFirst ?? false;
  const results: ScanResult[] = [];
  const seen = new Set<string>();

  const add = (host: string, source: ScanResult["source"]) => {
    if (seen.has(host)) return;
    seen.add(host);
    results.push({
      host,
      port,
      address: `${host}:${port}`,
      source,
    });
  };

  const myIP = getLocalIP();
  const mySubnet = myIP ? subnetOf(myIP) : null;
  if (!mySubnet) {
    opts?.onProgress?.("无法获取本机内网 IP，请手动输入 Core 地址");
    return results;
  }

  opts?.onProgress?.(`当前手机 IP: ${myIP}，扫描 ${mySubnet}.0/24 ...`);

  const historyHosts = (opts?.history || [])
    .map((a) => a.split(":")[0])
    .filter((host) => subnetOf(host) === mySubnet);
  if (historyHosts.length > 0) {
    await scanHosts(historyHosts, port, (h) => add(h, "history"), externalSignal, stopOnFirst);
    if (stopOnFirst && results.length > 0) {
      opts?.onProgress?.(`扫描完成，找到 ${results.length} 个 Core`);
      return results;
    }
  }

  const hosts: string[] = [];
  for (let i = 1; i < 255; i++) hosts.push(`${mySubnet}.${i}`);
  await scanHosts(
    hosts.filter((h) => !seen.has(h)),
    port,
    (h) => add(h, "current-subnet"),
    externalSignal,
    stopOnFirst
  );

  opts?.onProgress?.(`扫描完成，找到 ${results.length} 个 Core`);
  return results;
}
