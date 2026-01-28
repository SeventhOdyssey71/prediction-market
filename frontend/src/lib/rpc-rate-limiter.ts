/**
 * RPC Rate Limiter - Prevents 429 errors by controlling request frequency
 */

interface QueuedRequest {
  fn: () => Promise<any>;
  resolve: (value: any) => void;
  reject: (error: any) => void;
  priority: number;
  timestamp: number;
}

class RPCRateLimiter {
  private queue: QueuedRequest[] = [];
  private activeRequests = 0;
  private maxConcurrentRequests = 1; // Ultra conservative - only 1 concurrent request
  private requestsPerSecond = 1; // Max 1 request per second (extremely conservative to prevent 429s)
  private lastRequestTime = 0;
  private requestTimes: number[] = [];
  private isProcessing = false;

  async addRequest<T>(
    fn: () => Promise<T>,
    priority: number = 1
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const request: QueuedRequest = {
        fn,
        resolve,
        reject,
        priority,
        timestamp: Date.now()
      };

      // Add to queue with priority sorting
      this.queue.push(request);
      this.queue.sort((a, b) => b.priority - a.priority);

      // Start processing if not already
      if (!this.isProcessing) {
        this.processQueue();
      }
    });
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    while (this.queue.length > 0 || this.activeRequests > 0) {
      // Wait if we're at max concurrent requests
      if (this.activeRequests >= this.maxConcurrentRequests) {
        await this.sleep(100);
        continue;
      }

      // Check rate limit
      if (!this.canMakeRequest()) {
        await this.sleep(500); // Wait 500ms before checking again (conservative)
        continue;
      }

      const request = this.queue.shift();
      if (!request) {
        await this.sleep(50);
        continue;
      }

      // Remove stale requests (older than 60 seconds)
      if (Date.now() - request.timestamp > 60000) {
        request.reject(new Error('Request timeout'));
        continue;
      }

      this.activeRequests++;
      this.recordRequest();

      // Execute request
      try {
        const result = await request.fn();
        request.resolve(result);
      } catch (error) {
        // If it's a 429 error, add exponential backoff
        if (error?.toString().includes('429')) {
          console.warn('Rate limit hit, backing off...');
          await this.sleep(5000 + Math.random() * 5000); // 5-10 second backoff
        }
        request.reject(error);
      } finally {
        this.activeRequests--;
      }

      // Ultra conservative delay between requests (prevents 429s)
      await this.sleep(1500); // Increased to 1.5 seconds between requests
    }

    this.isProcessing = false;
  }

  private canMakeRequest(): boolean {
    const now = Date.now();

    // Clean old request times (older than 1 second)
    this.requestTimes = this.requestTimes.filter(time => now - time < 1000);

    // Check if we can make a request
    return this.requestTimes.length < this.requestsPerSecond;
  }

  private recordRequest(): void {
    const now = Date.now();
    this.requestTimes.push(now);
    this.lastRequestTime = now;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Get queue stats
  getStats() {
    return {
      queueLength: this.queue.length,
      activeRequests: this.activeRequests,
      recentRequestCount: this.requestTimes.length,
      isProcessing: this.isProcessing
    };
  }

  // Clear the queue (useful for cleanup)
  clear(): void {
    this.queue.forEach(req => req.reject(new Error('Queue cleared')));
    this.queue = [];
    this.requestTimes = [];
  }
}

// Global rate limiter instance
export const rpcRateLimiter = new RPCRateLimiter();

// Decorator function to wrap RPC calls
export function withRateLimit<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  priority: number = 1
): T {
  return ((...args: any[]) => {
    return rpcRateLimiter.addRequest(() => fn(...args), priority);
  }) as T;
}