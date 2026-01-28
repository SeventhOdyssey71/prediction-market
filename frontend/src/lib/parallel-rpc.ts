import { Connection } from '@solana/web3.js';

// Rate limiting configuration
interface RateLimitConfig {
  maxRequestsPerSecond: number;
  maxConcurrentRequests: number;
  retryDelay: number;
  maxRetries: number;
}

// RPC endpoint with health tracking
interface RPCEndpoint {
  name: string;
  url: string;
  connection: Connection;
  isHealthy: boolean;
  lastError?: string;
  lastErrorTime?: number;
  requestCount: number;
  totalRequests: number;
  avgResponseTime: number;
  lastRequestTime: number;
  consecutiveFailures: number; // Track consecutive failures for more resilient health checks
}

// Request queue item
interface QueuedRequest {
  method: string;
  params: any[];
  resolve: (value: any) => void;
  reject: (error: any) => void;
  timestamp: number;
  retryCount: number;
}

export class ParallelRPCManager {
  private endpoints: RPCEndpoint[] = [];
  private requestQueue: QueuedRequest[] = [];
  private activeRequests = 0;
  private rateLimitConfig: RateLimitConfig;
  private requestTimes: number[] = [];
  private isProcessing = false;

  // Mainnet endpoints - optimized for production use
  private static readonly MAINNET_ENDPOINTS = [
    {
      name: 'dRPC Mainnet',
      url: 'https://solana.drpc.org'
    },
    {
      name: 'Allnodes Mainnet',
      url: 'https://solana-rpc.publicnode.com'
    },
    {
      name: 'LeoRPC Mainnet',
      url: 'https://solana.leorpc.com/?api_key=FREE'
    },
    {
      name: 'GenesysGo Mainnet',
      url: 'https://api.mainnet.solana.com'
    }
  ];

  constructor(rateLimitConfig?: Partial<RateLimitConfig>) {
    this.rateLimitConfig = {
      maxRequestsPerSecond: 3, // More reasonable for dev - 3 requests per second
      maxConcurrentRequests: 2, // Allow 2 concurrent requests
      retryDelay: 2000, // 2 second base retry delay instead of 5
      maxRetries: 3, // Fewer retries with shorter delays
      ...rateLimitConfig
    };

    this.initializeEndpoints();
    this.startHealthCheck();
    this.startQueueProcessor();
  }

  private initializeEndpoints(): void {
    this.endpoints = ParallelRPCManager.MAINNET_ENDPOINTS.map(endpoint => ({
      ...endpoint,
      connection: new Connection(endpoint.url, {
        commitment: 'confirmed',
        confirmTransactionInitialTimeout: 10000,
        disableRetryOnRateLimit: true // We handle retries ourselves
      }),
      isHealthy: true,
      requestCount: 0,
      totalRequests: 0,
      avgResponseTime: 0,
      lastRequestTime: 0,
      consecutiveFailures: 0
    }));

    console.log(`🔗 Initialized ${this.endpoints.length} parallel mainnet RPC endpoints`);
  }

  // Health check every 2 minutes to reduce RPC usage
  private startHealthCheck(): void {
    setInterval(async () => {
      await this.checkEndpointHealth();
    }, 120000); // 2 minutes
  }

  private async checkEndpointHealth(): Promise<void> {
    for (const endpoint of this.endpoints) {
      try {
        const start = Date.now();
        await endpoint.connection.getVersion();
        const responseTime = Date.now() - start;

        // Success - reset failure count and mark healthy
        endpoint.consecutiveFailures = 0;
        endpoint.isHealthy = true;
        endpoint.avgResponseTime = (endpoint.avgResponseTime + responseTime) / 2;
        endpoint.lastError = undefined;
        endpoint.lastErrorTime = undefined;

      } catch (error: any) {
        endpoint.consecutiveFailures++;
        endpoint.lastError = error?.message || 'Unknown error';
        endpoint.lastErrorTime = Date.now();

        // Only mark as unhealthy after 3 consecutive failures
        if (endpoint.consecutiveFailures >= 3) {
          endpoint.isHealthy = false;
          console.warn(`⚠️ RPC endpoint marked unhealthy after ${endpoint.consecutiveFailures} failures: ${endpoint.name} - ${endpoint.lastError}`);
        } else {
          console.log(`🔄 RPC endpoint failure ${endpoint.consecutiveFailures}/3: ${endpoint.name} - ${endpoint.lastError}`);
        }
      }
    }
  }

  // Get the best available endpoint (healthy + lowest load)
  private getBestEndpoint(): RPCEndpoint | null {
    const healthyEndpoints = this.endpoints.filter(ep => ep.isHealthy);

    if (healthyEndpoints.length === 0) {
      console.warn('⚠️ No healthy RPC endpoints available, using fallback endpoint');

      // FALLBACK: Use the first endpoint even if marked unhealthy
      // This prevents the system from completely failing
      if (this.endpoints.length > 0) {
        const fallbackEndpoint = this.endpoints[0];
        console.log(`🔄 Using fallback endpoint: ${fallbackEndpoint.name}`);
        return fallbackEndpoint;
      }

      console.error('❌ No RPC endpoints configured!');
      return null;
    }

    // Select endpoint with lowest current load
    return healthyEndpoints.reduce((best, current) => {
      const bestLoad = best.requestCount / (best.avgResponseTime || 1000);
      const currentLoad = current.requestCount / (current.avgResponseTime || 1000);
      return currentLoad < bestLoad ? current : best;
    });
  }

  // Rate limiting check
  private canMakeRequest(): boolean {
    const now = Date.now();

    // Clean old request times (older than 1 second)
    this.requestTimes = this.requestTimes.filter(time => now - time < 1000);

    // Check if we're under rate limit
    const underRateLimit = this.requestTimes.length < this.rateLimitConfig.maxRequestsPerSecond;
    const underConcurrencyLimit = this.activeRequests < this.rateLimitConfig.maxConcurrentRequests;

    return underRateLimit && underConcurrencyLimit;
  }

  // Queue processor - handles rate limiting and retries
  private startQueueProcessor(): void {
    if (this.isProcessing) return;
    this.isProcessing = true;

    const processQueue = async () => {
      while (this.requestQueue.length > 0) {
        if (!this.canMakeRequest()) {
          await new Promise(resolve => setTimeout(resolve, 500)); // Wait 500ms (longer)
          continue;
        }

        const request = this.requestQueue.shift()!;
        this.processRequest(request);
      }

      setTimeout(processQueue, 200); // Check queue every 200ms (less frequent)
    };

    processQueue();
  }

  private async processRequest(request: QueuedRequest): Promise<void> {
    const endpoint = this.getBestEndpoint();

    if (!endpoint) {
      if (request.retryCount < this.rateLimitConfig.maxRetries) {
        request.retryCount++;

        // When all endpoints are rate-limited, wait longer before retrying
        const allRateLimited = this.endpoints.every(ep =>
          ep.lastError?.includes('429') || ep.lastError?.includes('Too Many Requests')
        );

        const delay = allRateLimited ? 30000 : 5000; // 30s if all rate-limited, 5s otherwise

        setTimeout(() => {
          this.requestQueue.unshift(request); // Put back at front of queue
        }, delay);

        if (process.env.NODE_ENV === 'development' && allRateLimited) {
          console.warn(`All endpoints rate-limited, waiting ${delay}ms before retry`);
        }
        return;
      }

      request.reject(new Error('No healthy RPC endpoints available after retries'));
      return;
    }

    this.activeRequests++;
    this.requestTimes.push(Date.now());
    endpoint.requestCount++;
    endpoint.totalRequests++;
    endpoint.lastRequestTime = Date.now();

    try {
      const start = Date.now();

      // Make the actual RPC call
      const result = await (endpoint.connection as any)._rpcRequest(request.method, request.params);

      const responseTime = Date.now() - start;
      endpoint.avgResponseTime = (endpoint.avgResponseTime + responseTime) / 2;

      request.resolve(result);

    } catch (error: any) {
      const isRateLimit = error?.message?.includes('429') ||
                         error?.message?.includes('Too Many Requests') ||
                         error?.message?.includes('rate limit');

      if (isRateLimit) {
        endpoint.requestCount = Math.max(0, endpoint.requestCount - 3); // Reduce load score more
        console.warn(`🔄 Rate limited on ${endpoint.name}, backing off...`);

        if (request.retryCount < this.rateLimitConfig.maxRetries) {
          request.retryCount++;
          // Exponential backoff: 3s, 6s, 12s delays
          const exponentialDelay = this.rateLimitConfig.retryDelay * Math.pow(2, request.retryCount - 1);
          console.log(`⏳ Waiting ${exponentialDelay}ms before retry ${request.retryCount}/${this.rateLimitConfig.maxRetries}`);

          setTimeout(() => {
            this.requestQueue.unshift(request); // Retry after exponential delay
          }, exponentialDelay);
        } else {
          console.error(`❌ Max retries exceeded for ${endpoint.name}`);
          request.reject(error);
        }
      } else {
        // Mark endpoint as potentially unhealthy
        endpoint.isHealthy = false;
        endpoint.lastError = error?.message;
        endpoint.lastErrorTime = Date.now();

        request.reject(error);
      }
    } finally {
      this.activeRequests--;
      endpoint.requestCount = Math.max(0, endpoint.requestCount - 1);
    }
  }

  // Public method to make RPC calls
  public async makeRPCCall(method: string, params: any[] = []): Promise<any> {
    return new Promise((resolve, reject) => {
      const request: QueuedRequest = {
        method,
        params,
        resolve,
        reject,
        timestamp: Date.now(),
        retryCount: 0
      };

      this.requestQueue.push(request);
    });
  }

  // Wrapper methods for common Solana RPC calls
  public async getVersion(): Promise<any> {
    return this.makeRPCCall('getVersion');
  }

  public async getBalance(pubkey: string): Promise<any> {
    return this.makeRPCCall('getBalance', [pubkey]);
  }

  public async getAccountInfo(pubkey: string, config?: any): Promise<any> {
    return this.makeRPCCall('getAccountInfo', [pubkey, config]);
  }

  public async getProgramAccounts(pubkey: string, config?: any): Promise<any> {
    return this.makeRPCCall('getProgramAccounts', [pubkey, config]);
  }

  public async sendTransaction(transaction: string, config?: any): Promise<any> {
    return this.makeRPCCall('sendTransaction', [transaction, config]);
  }

  public async simulateTransaction(transaction: string, config?: any): Promise<any> {
    return this.makeRPCCall('simulateTransaction', [transaction, config]);
  }

  // Get statistics about RPC usage
  public getStats() {
    const totalRequests = this.endpoints.reduce((sum, ep) => sum + ep.totalRequests, 0);
    const healthyCount = this.endpoints.filter(ep => ep.isHealthy).length;
    const avgResponseTime = this.endpoints.reduce((sum, ep) => sum + ep.avgResponseTime, 0) / this.endpoints.length;

    return {
      endpoints: this.endpoints.map(ep => ({
        name: ep.name,
        url: ep.url,
        isHealthy: ep.isHealthy,
        totalRequests: ep.totalRequests,
        currentLoad: ep.requestCount,
        avgResponseTime: Math.round(ep.avgResponseTime),
        lastError: ep.lastError
      })),
      summary: {
        totalEndpoints: this.endpoints.length,
        healthyEndpoints: healthyCount,
        totalRequests,
        avgResponseTime: Math.round(avgResponseTime),
        queueLength: this.requestQueue.length,
        activeRequests: this.activeRequests,
        requestsPerSecond: this.requestTimes.length
      }
    };
  }

  // Get a standard Connection object that uses this parallel system
  public getConnection(): Connection {
    const mockConnection = new Connection(this.endpoints[0].url);

    // Override the _rpcRequest method to use our parallel system
    (mockConnection as any)._rpcRequest = (method: string, params: any[]) => {
      return this.makeRPCCall(method, params);
    };

    return mockConnection;
  }

  // Reset stats and health status
  public reset(): void {
    this.endpoints.forEach(endpoint => {
      endpoint.requestCount = 0;
      endpoint.totalRequests = 0;
      endpoint.isHealthy = true;
      endpoint.lastError = undefined;
      endpoint.lastErrorTime = undefined;
      endpoint.consecutiveFailures = 0;
    });

    this.requestQueue = [];
    this.activeRequests = 0;
    this.requestTimes = [];

    console.log('🔄 Parallel RPC manager reset');
  }
}

// Singleton instance for the app
let rpcManagerInstance: ParallelRPCManager | null = null;

export function getParallelRPC(): ParallelRPCManager {
  if (!rpcManagerInstance) {
    rpcManagerInstance = new ParallelRPCManager();
  }
  return rpcManagerInstance;
}

export function getOptimizedConnection(): Connection {
  return getParallelRPC().getConnection();
}

// Export for debugging
export function getRPCStats() {
  return getParallelRPC().getStats();
}