const CACHE_KEY = "tenkir-session-verified-at";
const CACHE_TTL_MS = 30_000; // 30 seconds

export function markSessionVerified() {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(CACHE_KEY, String(Date.now()));
  } catch {
    // ignore quota / private-mode errors
  }
}

export function wasSessionRecentlyVerified(): boolean {
  if (typeof sessionStorage === "undefined") return false;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    return Date.now() - at < CACHE_TTL_MS;
  } catch {
    return false;
  }
}

export function clearSessionVerified() {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}