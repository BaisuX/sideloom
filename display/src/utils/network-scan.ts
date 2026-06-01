// 局域网 Core 扫描工具
// 综合策略：APK 平台用 plus.networkinfo 取本机 IP 直接扫本网段；
// 浏览器扫描常见私有网段；并发 + 超时控制；失败兜底用户手动输入。

function combinedAbortSignal(a: AbortSignal, b: AbortSignal): AbortSignal {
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
  source: "history" | "current-subnet" | "common-subnet";
}

const DEFAULT_PORT = 30001;
const FETCH_TIMEOUT_MS = 400;
const CONCURRENT_LIMIT = 40;

// 常见私有网段（按使用频率排序）
const COMMON_SUBNETS = [
  "192.168.1",
  "192.168.0",
  "192.168.31", // 小米路由器常用
  "192.168.2",
  "192.168.43", // Android 热点
  "172.20.10",  // iOS 热点
  "10.0.0",
  "10.0.1",
];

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
  signal: AbortSignal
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
          const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
          try {
            if (await probe(host, port, inner)) {
              onFound(host);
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
}): Promise<ScanResult[]> {
  const port = opts?.port ?? DEFAULT_PORT;
  const externalSignal = opts?.signal ?? new AbortController().signal;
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

  // 1) 历史成功的 IP 优先（即时）
  opts?.onProgress?.("检查历史地址...");
  if (opts?.history && opts.history.length > 0) {
    const historyHosts = opts.history.map((a) => a.split(":")[0]);
    await scanHosts(historyHosts, port, (h) => add(h, "history"), externalSignal);
  }

  // 2) APK 环境：扫本机当前网段
  const myIP = getLocalIP();
  const mySubnet = myIP ? subnetOf(myIP) : null;
  if (mySubnet) {
    opts?.onProgress?.(`扫描本机网段 ${mySubnet}.0/24 ...`);
    const hosts: string[] = [];
    for (let i = 1; i < 255; i++) hosts.push(`${mySubnet}.${i}`);
    await scanHosts(
      hosts.filter((h) => !seen.has(h)),
      port,
      (h) => add(h, "current-subnet"),
      externalSignal
    );
  }

  // 3) 浏览器/兜底：扫常见网段（已扫过的本网段会自动跳过）
  opts?.onProgress?.("扫描常见网段...");
  for (const subnet of COMMON_SUBNETS) {
    if (externalSignal.aborted) break;
    if (subnet === mySubnet) continue;
    const hosts: string[] = [];
    for (let i = 1; i < 255; i++) hosts.push(`${subnet}.${i}`);
    await scanHosts(
      hosts.filter((h) => !seen.has(h)),
      port,
      (h) => add(h, "common-subnet"),
      externalSignal
    );
  }

  opts?.onProgress?.(`扫描完成，找到 ${results.length} 个 Core`);
  return results;
}
