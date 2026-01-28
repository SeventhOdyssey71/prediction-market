"use client";

import { useState, useEffect } from 'react';
import { Sol13Market } from '@/lib/sol13-client';
import { RealBet } from './useRealBets';

export interface ResolvedMarket {
  marketId: string;
  symbol: string;
  startPrice: number;
  endPrice: number;
  priceChange: number; // percentage
  outcome: 'up' | 'down';
  endTime: number;
  resolvedAt: number;
}

export interface MarketResolution {
  market: ResolvedMarket;
  winningBets: RealBet[];
  losingBets: RealBet[];
  totalWinningPool: number;
  totalLosingPool: number;
  totalPool: number;
}

export function useMarketResolution() {
  const [resolvedMarkets, setResolvedMarkets] = useState<Map<string, ResolvedMarket>>(new Map());
  const [isResolving, setIsResolving] = useState(false);

  // Get current price for a symbol from various sources
  const getCurrentPrice = async (symbol: string): Promise<number | null> => {
    try {
      // First try DexScreener for current price
      if (symbol === 'SOL/USD') {
        const response = await fetch('https://api.dexscreener.com/latest/dex/tokens/So11111111111111111111111111111111111111112');
        if (response.ok) {
          const data = await response.json();
          if (data.pairs?.[0]?.priceUsd) {
            return parseFloat(data.pairs[0].priceUsd);
          }
        }
      }

      // Fallback to CoinGecko
      const coinGeckoIds: Record<string, string> = {
        'SOL/USD': 'solana',
        'BTC/USD': 'bitcoin',
        'ETH/USD': 'ethereum'
      };

      const coinId = coinGeckoIds[symbol];
      if (coinId) {
        const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`);
        if (response.ok) {
          const data = await response.json();
          return data[coinId]?.usd || null;
        }
      }

      console.warn(`Failed to get current price for ${symbol}`);
      return null;
    } catch (error) {
      console.error(`Error fetching price for ${symbol}:`, error);
      return null;
    }
  };

  // Check if a market should be resolved
  const checkMarketForResolution = async (market: Sol13Market): Promise<ResolvedMarket | null> => {
    const now = Math.floor(Date.now() / 1000);

    // Only resolve markets that have ended but aren't already resolved
    if (now < market.endTs || resolvedMarkets.has(market.publicKey.toString())) {
      return null;
    }

    if (!market.symbol) {
      console.warn('⚠️ Market missing symbol, skipping resolution');
      return null;
    }

    console.log(`🔍 Checking market ${market.symbol} for resolution...`);

    // Get current price
    const endPrice = await getCurrentPrice(market.symbol);
    if (!endPrice) {
      console.warn(`⚠️ Could not get end price for ${market.symbol}, skipping resolution`);
      return null;
    }

    // Calculate price change
    const startPrice = market.startPrice;
    const priceChange = ((endPrice - startPrice) / startPrice) * 100;
    const outcome = priceChange > 0 ? 'up' : 'down';

    const resolved: ResolvedMarket = {
      marketId: market.publicKey.toString(),
      symbol: market.symbol,
      startPrice,
      endPrice,
      priceChange,
      outcome,
      endTime: market.endTs,
      resolvedAt: now
    };

    console.log(` Market ${market.symbol} resolved: ${startPrice.toFixed(4)} → ${endPrice.toFixed(4)} (${priceChange.toFixed(2)}%) = ${outcome.toUpperCase()} wins`);

    return resolved;
  };

  // Resolve multiple markets
  const resolveMarkets = async (markets: Sol13Market[], allBets: RealBet[]): Promise<MarketResolution[]> => {
    if (!markets.length || isResolving) return [];

    setIsResolving(true);
    const resolutions: MarketResolution[] = [];

    try {
      console.log(`🎯 Checking ${markets.length} markets for resolution...`);

      for (const market of markets) {
        const resolved = await checkMarketForResolution(market);
        if (!resolved) continue;

        // Update local resolved markets cache
        setResolvedMarkets(prev => new Map(prev).set(resolved.marketId, resolved));

        // Find all bets for this market
        const marketBets = allBets.filter(bet => bet.marketId === resolved.marketId);
        if (marketBets.length === 0) continue;

        // Separate winning and losing bets
        const winningBets = marketBets.filter(bet => bet.side === resolved.outcome);
        const losingBets = marketBets.filter(bet => bet.side !== resolved.outcome);

        const totalWinningPool = winningBets.reduce((sum, bet) => sum + bet.amount, 0);
        const totalLosingPool = losingBets.reduce((sum, bet) => sum + bet.amount, 0);
        const totalPool = totalWinningPool + totalLosingPool;

        console.log(`📊 Market ${resolved.symbol} resolution summary:`);
        console.log(`   ${resolved.outcome.toUpperCase()} wins with ${winningBets.length} bets (${totalWinningPool.toFixed(3)} SOL)`);
        console.log(`   ${winningBets.length === 0 ? 'No winners' : losingBets.length} lose with ${losingBets.length} bets (${totalLosingPool.toFixed(3)} SOL)`);

        const resolution: MarketResolution = {
          market: resolved,
          winningBets,
          losingBets,
          totalWinningPool,
          totalLosingPool,
          totalPool
        };

        resolutions.push(resolution);

        // Update bet statuses in working API
        try {
          for (const bet of winningBets) {
            // Calculate payout for this winning bet
            const payout = totalWinningPool > 0 ? (bet.amount * totalPool) / totalWinningPool : bet.amount;

            await fetch('/api/markets/working/bet', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                signature: bet.signature,
                status: 'won',
                payout: payout
              })
            });
          }

          for (const bet of losingBets) {
            await fetch('/api/markets/working/bet', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                signature: bet.signature,
                status: 'lost'
              })
            });
          }
        } catch (apiError) {
          console.warn('Failed to update bet statuses in API:', apiError);
        }
      }

      if (resolutions.length > 0) {
        console.log(`🎉 Successfully resolved ${resolutions.length} markets`);
      }

    } catch (error) {
      console.error('❌ Error during market resolution:', error);
    } finally {
      setIsResolving(false);
    }

    return resolutions;
  };

  // Get resolution for a specific market
  const getMarketResolution = (marketId: string): ResolvedMarket | null => {
    return resolvedMarkets.get(marketId) || null;
  };

  // Calculate payout for a winning bet
  const calculatePayout = (bet: RealBet, resolution: MarketResolution): number => {
    if (bet.side !== resolution.market.outcome) return 0; // Losing bet

    const { totalPool, totalWinningPool } = resolution;
    if (totalWinningPool === 0) return bet.amount; // Refund if no winners

    // Pari-mutuel payout: (user_bet * total_pool) / winning_pool
    return (bet.amount * totalPool) / totalWinningPool;
  };

  // Check if a bet is claimable
  const isBetClaimable = (bet: RealBet): boolean => {
    const resolution = getMarketResolution(bet.marketId);
    if (!resolution) return false;

    return bet.side === resolution.outcome && bet.status !== 'claimed';
  };

  return {
    resolvedMarkets: Array.from(resolvedMarkets.values()),
    isResolving,
    resolveMarkets,
    getMarketResolution,
    calculatePayout,
    isBetClaimable,
    getCurrentPrice
  };
}