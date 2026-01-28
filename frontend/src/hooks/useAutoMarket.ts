import { useState, useEffect, useCallback, useRef } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';

// Market cycle configuration
export const AUTO_MARKET_CONFIG = {
  BETTING_DURATION: 12.5 * 60 * 1000, // 12 minutes 30 seconds
  RESOLUTION_DURATION: 30 * 1000,      // 30 seconds
  COOLDOWN_DURATION: 10 * 1000,        // 10 seconds
  TOTAL_CYCLE: 13 * 60 * 1000,         // 13 minutes total
  PRICE_THRESHOLD: 0.0025,              // 0.25% movement threshold
};

export type AutoMarketPhase = 'betting' | 'resolution' | 'cooldown';

export interface AutoMarketState {
  phase: AutoMarketPhase;
  timeRemaining: number;
  currentAsset: string;
  startPrice: number;
  currentPrice: number;
  priceChangePercent: number;
  marketAddress: string | null;
  cycleNumber: number;
  canPlaceBet: boolean;
  consecutiveFailures: number;
  isCircuitBreakerActive: boolean;
}

// Assets that cycle through automatically
const AUTO_ASSETS = ['SOL/USD', 'BTC/USD', 'ETH/USD'];

// Circuit breaker configuration
const CIRCUIT_BREAKER_CONFIG = {
  MAX_CONSECUTIVE_FAILURES: 3,
  COOLDOWN_CYCLES: 5, // Wait 5 cycles before retrying after circuit breaker trips
};

export const useAutoMarket = () => {
  const { connection } = useConnection();
  const wallet = useWallet();

  const [state, setState] = useState<AutoMarketState>({
    phase: 'cooldown',
    timeRemaining: AUTO_MARKET_CONFIG.COOLDOWN_DURATION,
    currentAsset: AUTO_ASSETS[0],
    startPrice: 0,
    currentPrice: 0,
    priceChangePercent: 0,
    marketAddress: null,
    cycleNumber: 0,
    canPlaceBet: false,
    consecutiveFailures: 0,
    isCircuitBreakerActive: false,
  });

  const phaseTimerRef = useRef<NodeJS.Timeout | null>(null);
  const priceUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);
  const initializedRef = useRef<boolean>(false); // Prevent multiple initializations

  // Simulate price fetching (replace with real Pyth integration)
  const getCurrentPrice = useCallback(async (symbol: string): Promise<number> => {
    const basePrice = symbol.includes('SOL') ? 144 :
                     symbol.includes('BTC') ? 94500 : 3210;

    const variation = (Math.random() - 0.5) * 0.02; // ±1% random variation
    return basePrice * (1 + variation);
  }, []);

  // Auto-create market via API with circuit breaker
  const createAutoMarket = useCallback(async (asset: string) => {
    try {
      const startPrice = await getCurrentPrice(asset);

      // Check circuit breaker
      if (state.isCircuitBreakerActive) {
        console.log(`🔴 Circuit breaker active - skipping market creation for ${asset}`);
        return { address: null, startPrice, failed: false }; // Not counted as failure when breaker is active
      }

      console.log(`🏭 Attempting to create market for ${asset}...`);

      // Create market via API
      const response = await fetch('/api/markets/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: asset,
          startPrice,
          duration: AUTO_MARKET_CONFIG.BETTING_DURATION,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log(` Auto-created market for ${asset}`);
        // Only return valid market addresses
        if (result.marketAddress && result.marketAddress.length > 20) {
          return { address: result.marketAddress, startPrice, failed: false };
        } else {
          console.warn('⚠️ API returned invalid market address');
          return { address: null, startPrice, failed: true };
        }
      } else if (response.status === 429) {
        // Rate limited
        const result = await response.json();
        console.warn(`🔴 Rate limited for ${asset}: ${result.error}`);
        return { address: null, startPrice, failed: false }; // Don't count rate limits as failures
      } else {
        const result = await response.json();
        const isKeeperError = result.errorType === 'KEEPER_REGISTRATION_ERROR';

        if (isKeeperError) {
          console.error(`🚨 KEEPER ERROR for ${asset}: ${result.error}`);
          console.error('   This is a critical infrastructure issue that needs manual fixing');
        } else {
          console.warn(`⚠️ Market creation failed (${response.status}): ${result.error}`);
        }

        return { address: null, startPrice, failed: true };
      }
    } catch (error) {
      console.error('💥 Auto market creation failed:', error);
      const startPrice = await getCurrentPrice(asset);
      return { address: null, startPrice, failed: true };
    }
  }, [getCurrentPrice, state.isCircuitBreakerActive]);

  // Start new betting phase
  const startBettingPhase = useCallback(async () => {
    console.log('🎯 Starting automated betting phase...');

    const currentIndex = state.cycleNumber % AUTO_ASSETS.length;
    const nextAsset = AUTO_ASSETS[currentIndex];

    // Check if we should reset circuit breaker
    const shouldResetCircuitBreaker = state.isCircuitBreakerActive &&
      (state.cycleNumber % CIRCUIT_BREAKER_CONFIG.COOLDOWN_CYCLES === 0);

    if (shouldResetCircuitBreaker) {
      console.log('🔄 Resetting circuit breaker - attempting market creation again');
    }

    const marketData = await createAutoMarket(nextAsset);

    setState(prev => {
      // Calculate new failure count and circuit breaker status
      let newConsecutiveFailures = prev.consecutiveFailures;
      let newIsCircuitBreakerActive = prev.isCircuitBreakerActive;

      if (shouldResetCircuitBreaker) {
        newConsecutiveFailures = 0;
        newIsCircuitBreakerActive = false;
      }

      if (marketData.failed) {
        newConsecutiveFailures++;
        if (newConsecutiveFailures >= CIRCUIT_BREAKER_CONFIG.MAX_CONSECUTIVE_FAILURES) {
          newIsCircuitBreakerActive = true;
          console.log(`🔴 Circuit breaker activated after ${newConsecutiveFailures} consecutive failures`);
          console.log(`⏸️ Market creation will be paused for ${CIRCUIT_BREAKER_CONFIG.COOLDOWN_CYCLES} cycles`);
        }
      } else if (marketData.address) {
        // Reset on success
        newConsecutiveFailures = 0;
        newIsCircuitBreakerActive = false;
      }

      return {
        ...prev,
        phase: 'betting',
        timeRemaining: AUTO_MARKET_CONFIG.BETTING_DURATION,
        currentAsset: nextAsset,
        startPrice: marketData.startPrice,
        currentPrice: marketData.startPrice,
        marketAddress: marketData.address,
        cycleNumber: prev.cycleNumber + 1,
        priceChangePercent: 0,
        canPlaceBet: marketData.address !== null,
        consecutiveFailures: newConsecutiveFailures,
        isCircuitBreakerActive: newIsCircuitBreakerActive,
      };
    });

    if (marketData.address) {
      console.log(`📈 Auto betting started: ${nextAsset} @ $${marketData.startPrice.toFixed(4)} (Market: ${marketData.address})`);
    } else if (state.isCircuitBreakerActive) {
      console.log(`🔴 Auto phase started: ${nextAsset} @ $${marketData.startPrice.toFixed(4)} (Circuit breaker active)`);
    } else {
      console.log(`⚠️ Auto phase started: ${nextAsset} @ $${marketData.startPrice.toFixed(4)} (Market creation failed)`);
    }
  }, [state.cycleNumber, state.consecutiveFailures, state.isCircuitBreakerActive, createAutoMarket]);

  // Start resolution phase
  const startResolutionPhase = useCallback(() => {
    console.log('🔒 Auto resolution phase...');

    setState(prev => ({
      ...prev,
      phase: 'resolution',
      timeRemaining: AUTO_MARKET_CONFIG.RESOLUTION_DURATION,
      canPlaceBet: false,
    }));

    // Determine winners based on 0.25% threshold
    const isWinner = Math.abs(state.priceChangePercent) >= (AUTO_MARKET_CONFIG.PRICE_THRESHOLD * 100);
    const winningSide = state.priceChangePercent >= (AUTO_MARKET_CONFIG.PRICE_THRESHOLD * 100) ? 'UP' :
                       state.priceChangePercent <= -(AUTO_MARKET_CONFIG.PRICE_THRESHOLD * 100) ? 'DOWN' : 'TIE';

    console.log(`💰 Auto resolution: ${isWinner ? winningSide + ' WINS' : 'NO WINNER'}`);
  }, [state.priceChangePercent]);

  // Start cooldown phase
  const startCooldownPhase = useCallback(() => {
    console.log('⏸️ Auto cooldown...');

    setState(prev => ({
      ...prev,
      phase: 'cooldown',
      timeRemaining: AUTO_MARKET_CONFIG.COOLDOWN_DURATION,
      marketAddress: null,
      canPlaceBet: false,
    }));
  }, []);

  // Update current price during betting
  const updatePrice = useCallback(async () => {
    if (state.phase !== 'betting' || !state.startPrice) return;

    try {
      const currentPrice = await getCurrentPrice(state.currentAsset);
      const priceChangePercent = ((currentPrice - state.startPrice) / state.startPrice) * 100;

      setState(prev => ({
        ...prev,
        currentPrice,
        priceChangePercent,
      }));
    } catch (error) {
      console.error('Price update failed:', error);
    }
  }, [state.phase, state.startPrice, state.currentAsset, getCurrentPrice]);

  // Main cycle timer effect
  useEffect(() => {
    if (phaseTimerRef.current) {
      clearInterval(phaseTimerRef.current);
    }

    phaseTimerRef.current = setInterval(() => {
      setState(prev => {
        const newTimeRemaining = prev.timeRemaining - 1000;

        if (newTimeRemaining <= 0) {
          switch (prev.phase) {
            case 'betting':
              setTimeout(startResolutionPhase, 100);
              break;
            case 'resolution':
              setTimeout(startCooldownPhase, 100);
              break;
            case 'cooldown':
              setTimeout(startBettingPhase, 100);
              break;
          }
          return prev;
        }

        return { ...prev, timeRemaining: newTimeRemaining };
      });
    }, 1000);

    return () => {
      if (phaseTimerRef.current) clearInterval(phaseTimerRef.current);
    };
  }, [state.phase, startBettingPhase, startResolutionPhase, startCooldownPhase]);

  // Price update timer during betting
  useEffect(() => {
    if (priceUpdateTimerRef.current) {
      clearInterval(priceUpdateTimerRef.current);
    }

    if (state.phase === 'betting') {
      priceUpdateTimerRef.current = setInterval(updatePrice, 5000);
      updatePrice(); // Update immediately
    }

    return () => {
      if (priceUpdateTimerRef.current) clearInterval(priceUpdateTimerRef.current);
    };
  }, [state.phase, updatePrice]);

  // Auto-start first cycle (only once, handle React.StrictMode)
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      console.log('🎯 Initializing auto market system (first time only)');

      const initTimer = setTimeout(() => {
        // Double-check we're still mounted and not duplicated
        if (initializedRef.current) {
          startBettingPhase();
        }
      }, 2000);

      return () => {
        clearTimeout(initTimer);
        // Reset in cleanup to handle React.StrictMode properly
        initializedRef.current = false;
      };
    }
  }, [startBettingPhase]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (phaseTimerRef.current) clearInterval(phaseTimerRef.current);
      if (priceUpdateTimerRef.current) clearInterval(priceUpdateTimerRef.current);
    };
  }, []);

  // Helper to check if threshold is met
  const isThresholdMet = (): boolean => {
    return Math.abs(state.priceChangePercent) >= (AUTO_MARKET_CONFIG.PRICE_THRESHOLD * 100);
  };

  // Get winning side if threshold is met
  const getWinningSide = (): 'UP' | 'DOWN' | null => {
    if (!isThresholdMet()) return null;
    return state.priceChangePercent >= (AUTO_MARKET_CONFIG.PRICE_THRESHOLD * 100) ? 'UP' : 'DOWN';
  };

  return {
    ...state,
    isThresholdMet,
    getWinningSide,
    formatTimeRemaining: (ms: number) => {
      const minutes = Math.floor(ms / 60000);
      const seconds = Math.floor((ms % 60000) / 1000);
      return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    },
  };
};