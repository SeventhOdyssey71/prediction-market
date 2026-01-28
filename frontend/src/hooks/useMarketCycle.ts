import { useState, useEffect, useCallback, useRef } from 'react';
import { createSol13Client } from '@/lib/sol13-client';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';

// Market cycle phases
export type MarketPhase = 'betting' | 'resolution' | 'cooldown';

// Market cycle configuration (in milliseconds)
export const MARKET_CONFIG = {
  BETTING_DURATION: 12.5 * 60 * 1000, // 12 minutes 30 seconds
  RESOLUTION_DURATION: 30 * 1000,      // 30 seconds
  COOLDOWN_DURATION: 10 * 1000,        // 10 seconds
  TOTAL_CYCLE: 13 * 60 * 1000,         // 13 minutes total
  PRICE_THRESHOLD: 0.0025,              // 0.25% movement threshold
};

// Asset configuration
export const SUPPORTED_ASSETS = [
  { symbol: 'SOL/USD', name: 'Solana', pythPriceId: 'ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d' },
  { symbol: 'BTC/USD', name: 'Bitcoin', pythPriceId: 'e62df6c8b4c85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43' },
  { symbol: 'ETH/USD', name: 'Ethereum', pythPriceId: 'ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace' },
];

export interface MarketCycleState {
  phase: MarketPhase;
  timeRemaining: number;
  currentAsset: typeof SUPPORTED_ASSETS[0];
  startPrice: number;
  currentPrice: number;
  priceChange: number;
  priceChangePercent: number;
  marketAddress: string | null;
  cycleNumber: number;
  isLoading: boolean;
  error: string | null;
}

export const useMarketCycle = () => {
  const { connection } = useConnection();
  const wallet = useWallet();

  // Market cycle state
  const [state, setState] = useState<MarketCycleState>({
    phase: 'cooldown',
    timeRemaining: MARKET_CONFIG.COOLDOWN_DURATION,
    currentAsset: SUPPORTED_ASSETS[0],
    startPrice: 0,
    currentPrice: 0,
    priceChange: 0,
    priceChangePercent: 0,
    marketAddress: null,
    cycleNumber: 0,
    isLoading: false,
    error: null,
  });

  // Timers
  const phaseTimerRef = useRef<NodeJS.Timeout | null>(null);
  const priceUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);
  const cycleStartTimeRef = useRef<number>(Date.now());

  // Get current price from Pyth (mock for now - replace with actual Pyth integration)
  const getCurrentPrice = useCallback(async (pythPriceId: string): Promise<number> => {
    try {
      // TODO: Replace with actual Pyth price feed integration
      // For now, simulate price movement
      const basePrice = pythPriceId.includes('sol') ? 144 :
                       pythPriceId.includes('btc') ? 94500 : 3210;

      const variation = (Math.random() - 0.5) * 0.02; // ±1% random variation
      return basePrice * (1 + variation);
    } catch (error) {
      console.error('Error fetching price:', error);
      return 0;
    }
  }, []);

  // Create a new market automatically
  const createAutoMarket = useCallback(async (asset: typeof SUPPORTED_ASSETS[0]) => {
    if (!wallet.connected || !wallet.publicKey) {
      console.log('Wallet not connected, skipping market creation');
      return null;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));

      // Get starting price
      const startPrice = await getCurrentPrice(asset.pythPriceId);

      // Create Sol13Client (using wallet if available, otherwise skip)
      const client = await createSol13Client(wallet as any);

      // Create market via API (this bypasses keeper registration issues)
      const response = await fetch('/api/markets/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: asset.symbol,
          startPrice,
          duration: MARKET_CONFIG.BETTING_DURATION,
        }),
      });

      if (!response.ok) {
        throw new Error(`Market creation failed: ${response.statusText}`);
      }

      const result = await response.json();
      console.log(` Auto-created market for ${asset.symbol}:`, result);

      return {
        address: result.marketAddress || 'mock-market-address',
        startPrice,
      };
    } catch (error) {
      console.error(`Failed to create market for ${asset.symbol}:`, error);
      // Continue with mock data for demo purposes
      const startPrice = await getCurrentPrice(asset.pythPriceId);
      return {
        address: `mock-${asset.symbol}-${Date.now()}`,
        startPrice,
      };
    } finally {
      setState(prev => ({ ...prev, isLoading: false }));
    }
  }, [connection, wallet, getCurrentPrice]);

  // Start betting phase
  const startBettingPhase = useCallback(async () => {
    console.log('🎯 Starting new betting phase...');

    // Cycle through assets (SOL -> BTC -> ETH -> repeat)
    const currentIndex = state.cycleNumber % SUPPORTED_ASSETS.length;
    const nextAsset = SUPPORTED_ASSETS[currentIndex];

    // Create market
    const marketData = await createAutoMarket(nextAsset);

    if (marketData) {
      setState(prev => ({
        ...prev,
        phase: 'betting',
        timeRemaining: MARKET_CONFIG.BETTING_DURATION,
        currentAsset: nextAsset,
        startPrice: marketData.startPrice,
        currentPrice: marketData.startPrice,
        marketAddress: marketData.address,
        cycleNumber: prev.cycleNumber + 1,
        priceChange: 0,
        priceChangePercent: 0,
      }));

      cycleStartTimeRef.current = Date.now();
      console.log(`📈 Betting phase started for ${nextAsset.symbol} at $${marketData.startPrice.toFixed(4)}`);
    }
  }, [state.cycleNumber, createAutoMarket]);

  // Start resolution phase
  const startResolutionPhase = useCallback(async () => {
    console.log('🔒 Starting resolution phase...');

    setState(prev => ({
      ...prev,
      phase: 'resolution',
      timeRemaining: MARKET_CONFIG.RESOLUTION_DURATION,
    }));

    // TODO: Implement actual market resolution logic
    // This would call the smart contract to resolve the market based on price movement
    console.log(`💰 Market resolution: ${state.priceChangePercent >= 0 ? 'UP' : 'DOWN'} winners!`);
  }, [state.priceChangePercent]);

  // Start cooldown phase
  const startCooldownPhase = useCallback(() => {
    console.log('⏸️  Starting cooldown phase...');

    setState(prev => ({
      ...prev,
      phase: 'cooldown',
      timeRemaining: MARKET_CONFIG.COOLDOWN_DURATION,
      marketAddress: null,
    }));
  }, []);

  // Update current price and calculate movement
  const updatePrice = useCallback(async () => {
    if (state.phase !== 'betting' || !state.startPrice) return;

    try {
      const currentPrice = await getCurrentPrice(state.currentAsset.pythPriceId);
      const priceChange = currentPrice - state.startPrice;
      const priceChangePercent = (priceChange / state.startPrice) * 100;

      setState(prev => ({
        ...prev,
        currentPrice,
        priceChange,
        priceChangePercent,
      }));
    } catch (error) {
      console.error('Error updating price:', error);
    }
  }, [state.phase, state.startPrice, state.currentAsset.pythPriceId, getCurrentPrice]);

  // Main cycle management effect
  useEffect(() => {
    // Clear existing timer
    if (phaseTimerRef.current) {
      clearInterval(phaseTimerRef.current);
    }

    // Phase transition timer (every second)
    phaseTimerRef.current = setInterval(() => {
      setState(prev => {
        const newTimeRemaining = prev.timeRemaining - 1000;

        // Phase completed - transition to next phase
        if (newTimeRemaining <= 0) {
          switch (prev.phase) {
            case 'betting':
              // Transition to resolution
              setTimeout(startResolutionPhase, 100);
              break;
            case 'resolution':
              // Transition to cooldown
              setTimeout(startCooldownPhase, 100);
              break;
            case 'cooldown':
              // Transition to betting (start new cycle)
              setTimeout(startBettingPhase, 100);
              break;
          }
          return prev; // Let the setTimeout callbacks handle the state update
        }

        return {
          ...prev,
          timeRemaining: newTimeRemaining,
        };
      });
    }, 1000);

    return () => {
      if (phaseTimerRef.current) {
        clearInterval(phaseTimerRef.current);
      }
    };
  }, [state.phase, startBettingPhase, startResolutionPhase, startCooldownPhase]);

  // Price update effect (during betting phase)
  useEffect(() => {
    if (priceUpdateTimerRef.current) {
      clearInterval(priceUpdateTimerRef.current);
    }

    if (state.phase === 'betting') {
      // Update price every 5 seconds during betting
      priceUpdateTimerRef.current = setInterval(updatePrice, 5000);

      // Update immediately
      updatePrice();
    }

    return () => {
      if (priceUpdateTimerRef.current) {
        clearInterval(priceUpdateTimerRef.current);
      }
    };
  }, [state.phase, updatePrice]);

  // Auto-start first cycle
  useEffect(() => {
    // Start the first cycle after a brief delay
    const initTimer = setTimeout(startBettingPhase, 2000);
    return () => clearTimeout(initTimer);
  }, []); // Only run once on mount

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (phaseTimerRef.current) clearInterval(phaseTimerRef.current);
      if (priceUpdateTimerRef.current) clearInterval(priceUpdateTimerRef.current);
    };
  }, []);

  // Helper functions
  const getPhaseDisplayName = (phase: MarketPhase): string => {
    switch (phase) {
      case 'betting': return 'BETTING OPEN';
      case 'resolution': return 'RESOLVING';
      case 'cooldown': return 'NEXT MARKET';
      default: return (phase as string).toUpperCase();
    }
  };

  const getPhaseColor = (phase: MarketPhase): string => {
    switch (phase) {
      case 'betting': return 'text-green-500';
      case 'resolution': return 'text-yellow-500';
      case 'cooldown': return 'text-gray-400';
      default: return 'text-white';
    }
  };

  const formatTimeRemaining = (ms: number): string => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const canPlaceBet = (): boolean => {
    return state.phase === 'betting' && !state.isLoading && state.marketAddress !== null;
  };

  return {
    ...state,
    // Helper functions
    getPhaseDisplayName,
    getPhaseColor,
    formatTimeRemaining,
    canPlaceBet,
    // Actions
    startBettingPhase,
    startResolutionPhase,
    startCooldownPhase,
  };
};