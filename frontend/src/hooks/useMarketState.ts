"use client";

import { useState, useEffect, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { Sol13Client, MarketState as ClientMarketState, MarketOutcome as ClientMarketOutcome } from '@/lib/sol13-client';

// Market timing constants from specification
const MARKET_DURATION_SECONDS = 13 * 60; // 780 seconds (13 minutes)
const LOCK_BEFORE_END_SECONDS = 30; // Betting closes 30 seconds before end
const BETTING_DURATION_SECONDS = MARKET_DURATION_SECONDS - LOCK_BEFORE_END_SECONDS; // 12:30

export enum MarketState {
  Open = 'Open',           // Betting allowed
  Locked = 'Locked',       // Betting closed, waiting for resolution
  Resolved = 'Resolved',   // Market resolved, winners can claim
  Cancelled = 'Cancelled'  // Market cancelled, everyone gets refund
}

export enum MarketOutcome {
  Pending = 'Pending',     // Not yet determined
  Up = 'Up',              // Price went UP
  Down = 'Down',          // Price went DOWN
  Cancelled = 'Cancelled' // Market was cancelled
}

export enum Side {
  Up = 'Up',
  Down = 'Down'
}

interface MarketData {
  marketId: string;
  assetSymbol: string;
  startTime: number;
  endTime: number;
  lockTime: number;
  startPrice: number;
  endPrice: number;
  state: MarketState;
  outcome: MarketOutcome;
  totalUpLamports: number;
  totalDownLamports: number;
  totalUpBettors: number;
  totalDownBettors: number;
  priceExpo: number;
}

interface TimeRemaining {
  total: number;        // Total seconds elapsed in market
  minutes: number;      // Minutes elapsed (0-12)
  seconds: number;      // Seconds elapsed (0-59)
  isLocked: boolean;    // Is betting locked?
  isEnded: boolean;     // Has market ended?
  phase: 'betting' | 'locked' | 'ended';
}

interface UseMarketStateReturn {
  currentMarket: MarketData | null;
  timeRemaining: TimeRemaining;
  loading: boolean;
  error: string | null;
  createNewMarket: (assetSymbol: string) => Promise<string>;
  placeBet: (side: Side, lamports: number, referrer?: string) => Promise<string>;
  claimWinnings: () => Promise<string>;
  refreshMarket: () => Promise<void>;
}

export function useMarketState(
  client: Sol13Client,
  assetSymbol: string = 'SOL/USD'
): UseMarketStateReturn {
  const { publicKey, connected } = useWallet();
  const [currentMarket, setCurrentMarket] = useState<MarketData | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<TimeRemaining>({
    total: 0,
    minutes: 0,
    seconds: 0,
    isLocked: false,
    isEnded: true,
    phase: 'ended'
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Calculate time elapsed for current market (0-13 minutes)
  const calculateTimeRemaining = useCallback((market: MarketData | null): TimeRemaining => {
    if (!market) {
      return {
        total: 0,
        minutes: 0,
        seconds: 0,
        isLocked: true,
        isEnded: true,
        phase: 'ended'
      };
    }

    const now = Date.now();
    const startTime = market.startTime;
    const lockTime = market.lockTime;
    const endTime = market.endTime;

    let elapsed = Math.max(0, now - startTime);
    let phase: 'betting' | 'locked' | 'ended' = 'ended';
    let isLocked = true;
    let isEnded = true;

    if (now < lockTime) {
      // Betting phase - show elapsed time from start
      elapsed = Math.max(0, now - startTime);
      phase = 'betting';
      isLocked = false;
      isEnded = false;
    } else if (now < endTime) {
      // Locked phase (30 seconds before end) - continue showing elapsed time
      elapsed = Math.max(0, now - startTime);
      phase = 'locked';
      isLocked = true;
      isEnded = false;
    } else {
      // Market ended - show full duration (13 minutes)
      elapsed = MARKET_DURATION_SECONDS * 1000;
      phase = 'ended';
      isLocked = true;
      isEnded = true;
    }

    const totalSeconds = Math.floor(elapsed / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return {
      total: totalSeconds,
      minutes,
      seconds,
      isLocked,
      isEnded,
      phase
    };
  }, []);

  // Fetch current or most recent market for asset
  const fetchCurrentMarket = useCallback(async () => {
    if (!client) {
      console.warn('Sol13Client not available');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Get active markets from client
      const markets = await client.getActiveMarkets();

      // Find current market for the asset symbol
      let market = markets.find(m =>
        m.symbol === assetSymbol &&
        m.state !== 'Resolved' &&
        m.state !== 'Cancelled'
      );

      if (!market) {
        // No active market found - trigger auto-creation via API
        console.log(`No active market found for ${assetSymbol}, triggering auto-creation...`);

        try {
          // First try to create a single market for this specific symbol
          console.log(`🎯 Creating market specifically for ${assetSymbol}...`);

          const createResponse = await fetch('/api/markets/create', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ symbol: assetSymbol }),
          });

          if (createResponse.ok) {
            const createResult = await createResponse.json();
            console.log('Market creation triggered:', createResult);

            // Wait for transaction processing
            await new Promise(resolve => setTimeout(resolve, 3000));

            // Fetch markets again
            const updatedMarkets = await client.getActiveMarkets();
            market = updatedMarkets.find(m =>
              m.symbol === assetSymbol &&
              m.state !== 'Resolved' &&
              m.state !== 'Cancelled'
            );

            if (market) {
              console.log(` Market created and found: ${market.publicKey.toString()}`);
            }
          } else {
            console.warn('Direct market creation failed. Trying auto-management fallback...');

            // Fallback to auto-management API
            const response = await fetch('/api/markets/auto-manage', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
            });

            if (response.ok) {
              const result = await response.json();
              console.log('Auto-management triggered:', result);

              // Wait for transaction processing
              await new Promise(resolve => setTimeout(resolve, 3000));

              // Fetch markets again
              const updatedMarkets = await client.getActiveMarkets();
              market = updatedMarkets.find(m =>
                m.symbol === assetSymbol &&
                m.state !== 'Resolved' &&
                m.state !== 'Cancelled'
              );

              if (market) {
                console.log(` Market found after auto-management: ${market.publicKey.toString()}`);
              }
            }
          }

        } catch (createError) {
          console.error('Error triggering market creation:', createError);
          // Fall back to mock market for development/demo purposes
          const now = Date.now();
          const startTime = now;
          const endTime = startTime + (MARKET_DURATION_SECONDS * 1000);
          const lockTime = endTime - (LOCK_BEFORE_END_SECONDS * 1000);

          market = {
            publicKey: new PublicKey('11111111111111111111111111111111'), // Mock publickey
            assetId: new Uint8Array(32), // Mock asset ID
            isMemeToken: false,
            symbol: assetSymbol,
            startTs: startTime,
            endTs: endTime,
            lockTs: lockTime,
            startPrice: 150.50, // This would come from real price feed
            endPrice: 0, // Use 0 instead of null for unresolved
            priceExpo: -8,
            state: 'Open' as MarketState,
            outcome: 'Pending' as MarketOutcome,
            totalUpLamports: 0,
            totalDownLamports: 0,
            totalUpBettors: 0,
            totalDownBettors: 0
          };
        }
      }

      // Transform to our interface if market exists
      if (market) {
        const marketData: MarketData = {
          marketId: market.publicKey.toString(),
          assetSymbol: market.symbol || assetSymbol,
          startTime: market.startTs,
          endTime: market.endTs,
          lockTime: market.lockTs,
          startPrice: market.startPrice,
          endPrice: market.endPrice,
          state: market.state as MarketState,
          outcome: market.outcome as MarketOutcome,
          totalUpLamports: market.totalUpLamports || 0,
          totalDownLamports: market.totalDownLamports || 0,
          totalUpBettors: market.totalUpBettors || 0,
          totalDownBettors: market.totalDownBettors || 0,
          priceExpo: market.priceExpo || -8
        };

        setCurrentMarket(marketData);
      } else {
        setCurrentMarket(null);
      }
    } catch (err) {
      console.error('Error fetching market:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch market');
    } finally {
      setLoading(false);
    }
  }, [client, assetSymbol]);

  // Create new market
  const createNewMarket = useCallback(async (symbol: string): Promise<string> => {
    if (!client) {
      throw new Error('Sol13Client not available');
    }

    setLoading(true);
    setError(null);

    try {
      // In real implementation, this would call smart contract
      console.log(`Creating new market for ${symbol}`);

      // Initialize client if needed
      await client.initialize();

      // Call real smart contract method
      const signature = await client.createMarket({ assetSymbol: symbol });

      console.log(`Market created successfully! Signature: ${signature}`);

      // Refresh market data to get the newly created market
      await fetchCurrentMarket();

      return signature;

    } catch (err) {
      console.error('Error creating market:', err);
      setError(err instanceof Error ? err.message : 'Failed to create market');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [client, fetchCurrentMarket]);

  // Place bet
  const placeBet = useCallback(async (side: Side, lamports: number, referrer?: string): Promise<string> => {
    if (!client) {
      throw new Error('Sol13Client not available');
    }

    if (!connected || !publicKey || !currentMarket) {
      throw new Error('Wallet not connected or no active market');
    }

    setLoading(true);
    setError(null);

    try {
      console.log(`Placing bet: ${lamports} lamports on ${side} for market ${currentMarket.marketId}`);

      // Initialize client if needed
      await client.initialize();

      // Call real smart contract method
      const marketPDA = new PublicKey(currentMarket.marketId);
      const sideString = side === Side.Up ? 'Up' : 'Down';
      const referrerPDA = referrer ? new PublicKey(referrer) : undefined;

      const signature = await client.placeBet(marketPDA, sideString, lamports, referrerPDA);

      console.log(`Bet placed successfully! Signature: ${signature}`);

      // Update local state to reflect the bet
      setCurrentMarket(prev => {
        if (!prev) return prev;

        const fee = Math.floor(lamports * 0.01); // 1% fee
        const netLamports = lamports - fee;

        return {
          ...prev,
          totalUpLamports: side === Side.Up
            ? prev.totalUpLamports + netLamports
            : prev.totalUpLamports,
          totalDownLamports: side === Side.Down
            ? prev.totalDownLamports + netLamports
            : prev.totalDownLamports,
          totalUpBettors: side === Side.Up
            ? prev.totalUpBettors + 1
            : prev.totalUpBettors,
          totalDownBettors: side === Side.Down
            ? prev.totalDownBettors + 1
            : prev.totalDownBettors,
        };
      });

      return signature;

    } catch (err) {
      console.error('Error placing bet:', err);
      setError(err instanceof Error ? err.message : 'Failed to place bet');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [connected, publicKey, currentMarket, client]);

  // Claim winnings
  const claimWinnings = useCallback(async (): Promise<string> => {
    if (!client) {
      throw new Error('Sol13Client not available');
    }

    if (!connected || !publicKey || !currentMarket) {
      throw new Error('Wallet not connected or no resolved market');
    }

    setLoading(true);
    setError(null);

    try {
      console.log(`Claiming winnings for market ${currentMarket.marketId}`);

      // Initialize client if needed
      await client.initialize();

      // Call real smart contract method
      const marketPDA = new PublicKey(currentMarket.marketId);
      const signature = await client.claimWinnings(marketPDA);

      console.log(`Winnings claimed successfully! Signature: ${signature}`);

      return signature;

    } catch (err) {
      console.error('Error claiming winnings:', err);
      setError(err instanceof Error ? err.message : 'Failed to claim winnings');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [connected, publicKey, currentMarket, client]);

  // Refresh market data
  const refreshMarket = useCallback(async () => {
    await fetchCurrentMarket();
  }, [fetchCurrentMarket]);

  // Update timer every second
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeRemaining(calculateTimeRemaining(currentMarket));
    }, 1000);

    return () => clearInterval(interval);
  }, [currentMarket, calculateTimeRemaining]);

  // Initial fetch
  useEffect(() => {
    fetchCurrentMarket();
  }, [fetchCurrentMarket]);

  // Smart auto-refresh market only when needed
  useEffect(() => {
    const interval = setInterval(() => {
      // Only auto-refresh if we have an active market or need one
      if (currentMarket && currentMarket.state === 'Open') {
        const now = Date.now();
        if (now < currentMarket.endTime) {
          fetchCurrentMarket(); // Only refresh if market is still active
        }
      } else if (!currentMarket) {
        fetchCurrentMarket(); // Try to get a market if we don't have one
      }
      // Stop refreshing for ended/resolved markets
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, [fetchCurrentMarket, currentMarket]);

  return {
    currentMarket,
    timeRemaining,
    loading,
    error,
    createNewMarket,
    placeBet,
    claimWinnings,
    refreshMarket
  };
}