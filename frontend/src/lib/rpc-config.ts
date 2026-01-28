// Working FREE Solana RPC endpoints - tested January 2026
// Run `npm run test:rpc` to re-test all endpoints

export interface RPCEndpoint {
  name: string;
  url: string;
  network: 'mainnet' | 'devnet' | 'testnet';
  responseTime: number;
  priority: number; // 1 = highest priority
}

//  VERIFIED WORKING FREE RPC ENDPOINTS (January 2026)
export const WORKING_RPC_ENDPOINTS: RPCEndpoint[] = [
  // DEVNET - For development and testing
  {
    name: 'OnFinality Devnet',
    url: 'https://solana-devnet.api.onfinality.io/public',
    network: 'devnet',
    responseTime: 925,
    priority: 1
  },
  {
    name: 'Solana Foundation Devnet',
    url: 'https://api.devnet.solana.com',
    network: 'devnet',
    responseTime: 1140,
    priority: 2
  },

  // MAINNET - For production use
  {
    name: 'dRPC Mainnet',
    url: 'https://solana.drpc.org',
    network: 'mainnet',
    responseTime: 591,
    priority: 1
  },
  {
    name: 'Allnodes Mainnet',
    url: 'https://solana-rpc.publicnode.com',
    network: 'mainnet',
    responseTime: 694,
    priority: 2
  },
  {
    name: 'LeoRPC Mainnet',
    url: 'https://solana.leorpc.com/?api_key=FREE',
    network: 'mainnet',
    responseTime: 777,
    priority: 3
  },
  {
    name: 'GenesysGo Mainnet',
    url: 'https://api.mainnet.solana.com',
    network: 'mainnet',
    responseTime: 802,
    priority: 4
  },
  {
    name: 'Solana Foundation Mainnet',
    url: 'https://api.mainnet-beta.solana.com',
    network: 'mainnet',
    responseTime: 817,
    priority: 5
  },
  {
    name: 'Pocket Network Mainnet',
    url: 'https://solana.api.pocket.network/',
    network: 'mainnet',
    responseTime: 853,
    priority: 6
  },
  {
    name: 'Solana Vibe Station',
    url: 'https://public.rpc.solanavibestation.com/',
    network: 'mainnet',
    responseTime: 884,
    priority: 7
  },

  // TESTNET
  {
    name: 'Solana Foundation Testnet',
    url: 'https://api.testnet.solana.com',
    network: 'testnet',
    responseTime: 736,
    priority: 1
  }
];

// Get best RPC for specific network
export function getBestRPC(network: 'mainnet' | 'devnet' | 'testnet'): RPCEndpoint {
  const networkEndpoints = WORKING_RPC_ENDPOINTS
    .filter(endpoint => endpoint.network === network)
    .sort((a, b) => a.priority - b.priority);

  if (networkEndpoints.length === 0) {
    throw new Error(`No working RPC endpoints found for ${network}`);
  }

  return networkEndpoints[0];
}

// Get all RPCs for a network sorted by priority (for fallback)
export function getAllRPCs(network: 'mainnet' | 'devnet' | 'testnet'): RPCEndpoint[] {
  return WORKING_RPC_ENDPOINTS
    .filter(endpoint => endpoint.network === network)
    .sort((a, b) => a.priority - b.priority);
}

// Get fastest RPC for a network
export function getFastestRPC(network: 'mainnet' | 'devnet' | 'testnet'): RPCEndpoint {
  const networkEndpoints = WORKING_RPC_ENDPOINTS
    .filter(endpoint => endpoint.network === network)
    .sort((a, b) => a.responseTime - b.responseTime);

  if (networkEndpoints.length === 0) {
    throw new Error(`No working RPC endpoints found for ${network}`);
  }

  return networkEndpoints[0];
}

// RPC Fallback Manager - automatically switches to working endpoint
export class RPCFallbackManager {
  private currentEndpoint: RPCEndpoint;
  private availableEndpoints: RPCEndpoint[];
  private failedEndpoints: Set<string> = new Set();

  constructor(network: 'mainnet' | 'devnet' | 'testnet') {
    this.availableEndpoints = getAllRPCs(network);
    this.currentEndpoint = this.availableEndpoints[0];
  }

  getCurrentEndpoint(): RPCEndpoint {
    return this.currentEndpoint;
  }

  // Mark current endpoint as failed and switch to next available
  markCurrentAsFailed(error?: string): RPCEndpoint | null {
    console.warn(`🔄 RPC endpoint failed: ${this.currentEndpoint.name} - ${error || 'Unknown error'}`);
    this.failedEndpoints.add(this.currentEndpoint.url);

    // Find next available endpoint that hasn't failed
    const nextEndpoint = this.availableEndpoints.find(
      endpoint => !this.failedEndpoints.has(endpoint.url) && endpoint.url !== this.currentEndpoint.url
    );

    if (nextEndpoint) {
      console.log(` Switching to: ${nextEndpoint.name}`);
      this.currentEndpoint = nextEndpoint;
      return nextEndpoint;
    }

    console.error('❌ No more working RPC endpoints available!');
    return null;
  }

  // Reset failed endpoints (e.g., after some time)
  resetFailedEndpoints(): void {
    this.failedEndpoints.clear();
    console.log('🔄 Reset failed RPC endpoints list');
  }

  // Get status summary
  getStatus() {
    return {
      current: this.currentEndpoint.name,
      failed: Array.from(this.failedEndpoints).length,
      available: this.availableEndpoints.length - this.failedEndpoints.size
    };
  }
}

// Export recommended endpoints for easy use
export const RECOMMENDED_ENDPOINTS = {
  DEVNET: 'https://solana-devnet.api.onfinality.io/public',
  MAINNET: 'https://solana.drpc.org',
  TESTNET: 'https://api.testnet.solana.com'
} as const;

// Export for environment variables
export const RPC_CONFIG = {
  // Current best performers
  FASTEST_DEVNET: getFastestRPC('devnet').url,
  FASTEST_MAINNET: getFastestRPC('mainnet').url,
  FASTEST_TESTNET: getFastestRPC('testnet').url,

  // Most reliable (lowest priority numbers)
  RELIABLE_DEVNET: getBestRPC('devnet').url,
  RELIABLE_MAINNET: getBestRPC('mainnet').url,
  RELIABLE_TESTNET: getBestRPC('testnet').url
};