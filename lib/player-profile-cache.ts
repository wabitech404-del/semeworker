const CACHE_TTL_MS = 30_000;

type CacheEntry = {
  data: unknown;
  savedAt: number;
};

// In-memory only. Profile details are not written to localStorage/sessionStorage.
let profileCache: CacheEntry | null = null;

export function getPlayerProfileCache<T>(): T | null {
  if (!profileCache) return null;

  if (Date.now() - profileCache.savedAt >= CACHE_TTL_MS) {
    profileCache = null;
    return null;
  }

  return profileCache.data as T;
}

export function setPlayerProfileCache<T>(data: T): void {
  profileCache = { data, savedAt: Date.now() };
}

export function clearPlayerProfileCache(): void {
  profileCache = null;
}
