
const CACHE_TTL_MS = 30_000; // 30 seconds

type WalletCacheEntry = {
  data: unknown;
  savedAt: number;
};

// In-memory only: not a cookie, localStorage, or sessionStorage.
let walletCache: WalletCacheEntry | null = null;

export function getPlayerWalletCache<T>(): T | null {
  if (!walletCache) return null;

  if (Date.now() - walletCache.savedAt >= CACHE_TTL_MS) {
    walletCache = null;
    return null;
  }

  return walletCache.data as T;
}

export function setPlayerWalletCache<T>(data: T): void {
  walletCache = {
    data,
    savedAt: Date.now(),
  };
}

export function clearPlayerWalletCache(): void {
  walletCache = null;
}