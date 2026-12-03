export const CACHE_TTLS = {
  MOVIES_MS: 5 * 60 * 1000,      // 5 minutes
  SHOWTIMES_MS: 2 * 60 * 1000,   // 2 minutes
  SEAT_PLAN_MS: 45 * 1000,       // 45 seconds
} as const;

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export interface CacheFetchOptions {
  ttlMs?: number;
  forceRefresh?: boolean;
}

/**
 * Generic in-memory TTL cache with optional in-flight request deduplication
 * and `forceRefresh` bypass support.
 */
export class TtlCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();
  private readonly inFlight = new Map<K, Promise<V>>();
  private readonly defaultTtlMs: number;

  constructor(defaultTtlMs: number = CACHE_TTLS.SHOWTIMES_MS) {
    this.defaultTtlMs = defaultTtlMs;
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  has(key: K): boolean {
    return this.get(key) !== undefined;
  }

  set(key: K, value: V, ttlMs: number = this.defaultTtlMs): void {
    const effectiveTtl = Math.max(0, ttlMs);
    this.store.set(key, {
      value,
      expiresAt: Date.now() + effectiveTtl,
    });
  }

  delete(key: K): boolean {
    this.inFlight.delete(key);
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }

  prune(): number {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  get size(): number {
    this.prune();
    return this.store.size;
  }

  async getOrFetch(
    key: K,
    fetcher: () => Promise<V>,
    options: CacheFetchOptions = {},
  ): Promise<V> {
    const { ttlMs = this.defaultTtlMs, forceRefresh = false } = options;

    if (!forceRefresh) {
      const cached = this.get(key);
      if (cached !== undefined) {
        return cached;
      }
      const existingPromise = this.inFlight.get(key);
      if (existingPromise) {
        return existingPromise;
      }
    }

    const fetchPromise = fetcher()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        if (this.inFlight.get(key) === fetchPromise) {
          this.inFlight.delete(key);
        }
      });

    this.inFlight.set(key, fetchPromise);
    return fetchPromise;
  }
}
