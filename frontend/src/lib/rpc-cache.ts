/**
 * RPC Cache - Lightweight caching for Solana RPC calls
 */

interface CacheEntry<T> {
  value: T;
  timestamp: number;
  ttl: number; // time to live in milliseconds
}

class RPCCache {
  private cache = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, Promise<any>>();
  private defaultTTL = 45000; // 45 seconds default TTL (ultra conservative to reduce 429 errors)

  private getEntry<T>(key: string): CacheEntry<T> | undefined {
    const entry = this.cache.get(key);
    if (!entry) {
      return undefined;
    }

    const now = Date.now();
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return undefined;
    }

    return entry;
  }

  set<T>(key: string, value: T, ttl?: number): void {
    this.cache.set(key, {
      value,
      timestamp: Date.now(),
      ttl: ttl ?? this.defaultTTL,
    });
  }

  get<T>(key: string): T | undefined {
    const entry = this.getEntry<T>(key);
    return entry ? entry.value : undefined;
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
    this.inFlight.clear();
  }

  has(key: string): boolean {
    return !!this.getEntry(key);
  }

  async getCached<T>(key: string, fetcher: () => Promise<T>, ttl?: number): Promise<T> {
    const entry = this.getEntry<T>(key);
    if (entry) {
      return entry.value;
    }

    if (this.inFlight.has(key)) {
      return this.inFlight.get(key)!;
    }

    const fetchPromise = (async () => {
      try {
        const value = await fetcher();
        this.set(key, value, ttl);
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, fetchPromise);
    return fetchPromise;
  }

  async batchRequests(requests: Array<{
    key: string;
    fetcher?: () => Promise<any>;
    fetchFn?: () => Promise<any>;
    ttl?: number
  }>): Promise<any[]> {
    const promises = requests.map(async (request, index) => {
      const fetchFunction = request.fetcher || request.fetchFn;
      if (!fetchFunction) {
        throw new Error('Either fetcher or fetchFn must be provided');
      }
      const result = await this.getCached(request.key, fetchFunction, request.ttl);
      return { index, result };
    });

    const resolvedPromises = await Promise.all(promises);
    resolvedPromises.sort((a, b) => a.index - b.index);

    return resolvedPromises.map(item => item.result);
  }

  getStats() {
    const now = Date.now();
    const keysToDelete: string[] = [];
    let hitCount = 0;
    let missCount = 0;

    this.cache.forEach((entry, key) => {
      if (now - entry.timestamp > entry.ttl) {
        keysToDelete.push(key);
      }
    });

    keysToDelete.forEach(key => this.cache.delete(key));

    return {
      size: this.cache.size,
      hitRate: hitCount / (hitCount + missCount) || 0,
      hitCount,
      missCount,
    };
  }

  size(): number {
    return this.getStats().size;
  }
}

export const rpcCache = new RPCCache();
