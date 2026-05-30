export function getStore(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem("sideloom") || "{}");
  } catch (e) {
    console.error("[Display] Store: localStorage 读取失败", e);
    return {};
  }
}

export function setStore(obj: Record<string, unknown>) {
  localStorage.setItem("sideloom", JSON.stringify(obj));
}

export function clearStore() {
  localStorage.removeItem("sideloom");
}