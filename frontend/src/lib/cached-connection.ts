/**
 * Cached Connection - Optimized Solana Connection with caching
 */

import { Connection, Commitment, AccountInfo, PublicKey } from '@solana/web3.js';
import { rpcCache } from './rpc-cache';
import { rpcRateLimiter } from './rpc-rate-limiter';
export class CachedConnection extends Connection {
  private cacheKeyPrefix: string;

  constructor(endpoint: string, commitment?: Commitment) {
    super(endpoint, commitment);
    this.cacheKeyPrefix = `connection:${endpoint}:`;
  }

  async getAccountInfo(
    publicKey: PublicKey,
    commitment?: Commitment
  ): Promise<AccountInfo<Buffer> | null> {
    const cacheKey = `${this.cacheKeyPrefix}getAccountInfo:${publicKey.toString()}:${commitment || 'finalized'}`;

    // Check cache first
    const cached = rpcCache.get<AccountInfo<Buffer> | null>(cacheKey);
    if (cached !== null && cached !== undefined) {
      return cached;
    }

    // Fetch from network with rate limiting
    const result = await rpcRateLimiter.addRequest(
      () => super.getAccountInfo(publicKey, commitment),
      2 // Medium priority
    );

    // Cache the result (longer TTL to reduce API calls)
    rpcCache.set(cacheKey, result, 15000); // 15 second cache (increased to reduce 429 errors)

    return result;
  }

  async getBalance(publicKey: PublicKey, commitment?: Commitment): Promise<number> {
    const cacheKey = `${this.cacheKeyPrefix}getBalance:${publicKey.toString()}:${commitment || 'finalized'}`;

    // Check cache first
    const cached = rpcCache.get<number>(cacheKey);
    if (cached !== null && cached !== undefined) {
      return cached;
    }

    // Fetch from network with rate limiting
    const result = await rpcRateLimiter.addRequest(
      () => super.getBalance(publicKey, commitment),
      3 // High priority for balance checks
    );

    // Cache the result (longer TTL to reduce API calls)
    rpcCache.set(cacheKey, result, 10000); // 10 second cache (increased to reduce 429 errors)

    return result;
  }

  async getLatestBlockhash(commitment?: Commitment) {
    const cacheKey = `${this.cacheKeyPrefix}getLatestBlockhash:${commitment || 'finalized'}`;

    // Check cache first
    const cached = rpcCache.get<any>(cacheKey);
    if (cached !== null) {
      return cached;
    }

    // Fetch from network with rate limiting
    const result = await rpcRateLimiter.addRequest(
      () => super.getLatestBlockhash(commitment),
      1 // Lower priority for blockhash
    );

    // Cache the result (longer TTL to reduce API calls)
    rpcCache.set(cacheKey, result, 5000); // 5 second cache (increased to reduce 429 errors)

    return result;
  }

  async isHealthy(): Promise<boolean> {
    try {
      // Test the connection by getting a recent blockhash
      await this.getLatestBlockhash();
      return true;
    } catch (error) {
      console.warn('Connection health check failed:', error);
      return false;
    }
  }

  // Clear all cached data for this connection
  clearCache(): void {
    rpcCache.clear();
  }
}

// Default connection instances
let defaultConnection: CachedConnection | null = null;
let devnetConnection: CachedConnection | null = null;
let mainnetConnection: CachedConnection | null = null;

export function getCachedConnection(endpoint?: string): CachedConnection {
  // Default to mainnet if no endpoint specified
  const rpcEndpoint = endpoint || process.env.NEXT_PUBLIC_RPC_URL || 'https://solana.drpc.org';

  // Return cached connection if available
  if (rpcEndpoint.includes('devnet')) {
    if (!devnetConnection) {
      devnetConnection = new CachedConnection(rpcEndpoint);
    }
    return devnetConnection;
  } else if (rpcEndpoint.includes('mainnet')) {
    if (!mainnetConnection) {
      mainnetConnection = new CachedConnection(rpcEndpoint);
    }
    return mainnetConnection;
  } else {
    if (!defaultConnection) {
      defaultConnection = new CachedConnection(rpcEndpoint);
    }
    return defaultConnection;
  }
}