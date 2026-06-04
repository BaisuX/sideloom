export function getStore(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem("sideloom") || "{}");
  } catch (e) {
    console.error("[Display] Store: localStorage 读取失败", e);
    return {};
  }
}

export function setStore(obj: Record<string, unknown>) {
  try {
    localStorage.setItem("sideloom", JSON.stringify(obj));
  } catch (e) {
    console.warn("[Display] Store: localStorage 写入失败", e);
  }
}

export function clearStore() {
  localStorage.removeItem("sideloom");
}

/** 记录历史成功的 Core 地址（最近 5 个，去重） */
export function rememberCoreAddress(address: string) {
  if (!address) return;
  const store = getStore();
  const list = Array.isArray(store.knownCores) ? (store.knownCores as string[]) : [];
  const filtered = list.filter((a) => a !== address);
  filtered.unshift(address);
  setStore({ ...store, knownCores: filtered.slice(0, 5) });
}

export function getKnownCoreAddresses(): string[] {
  const store = getStore();
  const list = Array.isArray(store.knownCores) ? (store.knownCores as string[]) : [];
  // 兼容旧版本：把 baseUrl 也并入
  if (store.baseUrl && typeof store.baseUrl === "string") {
    const addr = store.baseUrl as string;
    if (!list.includes(addr)) list.push(addr);
  }
  return list;
}