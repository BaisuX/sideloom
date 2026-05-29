export function getStore(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem("sideloom") || "{}");
  } catch {
    return {};
  }
}

export function setStore(obj: Record<string, unknown>) {
  localStorage.setItem("sideloom", JSON.stringify(obj));
}

export function clearStore() {
  localStorage.removeItem("sideloom");
}