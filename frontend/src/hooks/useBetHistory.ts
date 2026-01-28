"use client";

import { useState, useEffect } from 'react';
import { useSol13 } from '@/components/providers/Sol13Provider';
import { useWallet } from '@solana/wallet-adapter-react';

export interface BetHistoryEntry {
  signature: string;
  timestamp: number;
  marketSymbol: string;
  betSide: 'Up' | 'Down';
  betAmount: number;
  startPrice: number;
  endPrice: number | null;
  priceChangePercent: number | null;
  outcome: 'Win' | 'Loss' | 'Pending';
  payout: number;
  marketStatus: 'Open' | 'Resolved' | 'Cancelled';
  thresholdMet: boolean;
}

export interface BetAnalytics {
  totalBets: number;
  totalWagered: number;
  totalWins: number;
  totalLosses: number;
  winRate: number;
  netPnL: number;
  avgBetSize: number;
}

export function useBetHistory() {
  const { client, markets } = useSol13();
  const { publicKey } = useWallet();
  const [betHistory, setBetHistory] = useState<BetHistoryEntry[]>([]);
  const [analytics, setAnalytics] = useState<BetAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client || !publicKey) {
      setBetHistory([]);
      setAnalytics(null);
      return;
    }

    const fetchBetHistory = async () => {
      setLoading(true);
      setError(null);

      try {
        console.log('🔍 Fetching bet history...');

        // Get user positions across all markets
        const userPositions = await Promise.allSettled(
          markets.map(async (market) => {
            try {
              const position = await client.getUserPosition(market.publicKey, publicKey);
              if (position) {
                return { market, position };
              }
              return null;
            } catch (error) {
              // Skip markets where user has no position
              return null;
            }
          })
        );

        const validPositions = userPositions
          .filter((result): result is PromiseFulfilledResult<{market: any, position: any}> =>
            result.status === 'fulfilled' && result.value !== null
          )
          .map(result => result.value);

        console.log(`📊 Found ${validPositions.length} bet positions`);

        // Convert positions to bet history entries
        const betEntries: BetHistoryEntry[] = validPositions.map(({ market, position }) => {
          // Determine actual outcome based on market resolution with 0.25% threshold
          let outcome: 'Win' | 'Loss' | 'Pending' = 'Pending';
          let payout = 0;
          let priceChangePercent: number | null = null;
          let thresholdMet = false;

          const startPrice = market.startPrice * Math.pow(10, market.priceExpo);
          const endPrice = market.endPrice ? market.endPrice * Math.pow(10, market.priceExpo) : null;

          if (market.state === 'Resolved' && endPrice !== null) {
            // Calculate percentage change
            priceChangePercent = ((endPrice - startPrice) / startPrice) * 100;
            const THRESHOLD_PERCENT = 0.25; // 0.25% minimum movement required

            const userBetUp = position.side === 'Up';
            let userWon = false;

            if (userBetUp) {
              // UP bet wins if price increased by at least 0.25%
              thresholdMet = priceChangePercent >= THRESHOLD_PERCENT;
              userWon = thresholdMet;
            } else {
              // DOWN bet wins if price decreased by at least 0.25%
              thresholdMet = priceChangePercent <= -THRESHOLD_PERCENT;
              userWon = thresholdMet;
            }

            outcome = userWon ? 'Win' : 'Loss';

            // Debug logging for each bet
            console.log(`🎯 Bet Analysis - ${market.symbol}:`, {
              betSide: position.side,
              startPrice: startPrice.toFixed(4),
              endPrice: endPrice.toFixed(4),
              priceChangePercent: priceChangePercent.toFixed(3) + '%',
              thresholdRequired: THRESHOLD_PERCENT + '%',
              thresholdMet,
              outcome
            });

            // Calculate payout for wins (pari-mutuel system)
            if (userWon) {
              const totalPool = market.totalUpLamports + market.totalDownLamports;
              const winningPool = userBetUp ? market.totalUpLamports : market.totalDownLamports;
              const userNetBet = position.netLamports; // User's bet minus fees

              if (winningPool > 0) {
                payout = (userNetBet * totalPool) / winningPool;
              }
            }
          } else if (market.state === 'Cancelled') {
            outcome = 'Win'; // Cancelled markets refund the bet (net amount)
            payout = position.netLamports;
            thresholdMet = true; // Cancelled bets are always refunded
          }

          return {
            signature: `${market.publicKey.toString().slice(0, 8)}...`, // Abbreviated for display
            timestamp: market.startTs * 1000, // Convert to milliseconds
            marketSymbol: market.symbol,
            betSide: position.side,
            betAmount: position.grossLamports / 1e9, // Convert to SOL
            startPrice,
            endPrice,
            priceChangePercent,
            outcome,
            payout: payout / 1e9, // Convert to SOL
            marketStatus: market.state,
            thresholdMet
          };
        });

        // Sort by timestamp (newest first)
        betEntries.sort((a, b) => b.timestamp - a.timestamp);

        // Calculate analytics
        const totalBets = betEntries.length;
        const resolvedBets = betEntries.filter(bet => bet.outcome !== 'Pending');
        const totalWins = betEntries.filter(bet => bet.outcome === 'Win').length;
        const totalLosses = betEntries.filter(bet => bet.outcome === 'Loss').length;
        const totalWagered = betEntries.reduce((sum, bet) => sum + bet.betAmount, 0);
        const totalPayouts = betEntries.reduce((sum, bet) => sum + bet.payout, 0);
        const netPnL = totalPayouts - totalWagered;
        const winRate = resolvedBets.length > 0 ? (totalWins / resolvedBets.length) * 100 : 0;
        const avgBetSize = totalBets > 0 ? totalWagered / totalBets : 0;

        const analyticsData: BetAnalytics = {
          totalBets,
          totalWagered,
          totalWins,
          totalLosses,
          winRate,
          netPnL,
          avgBetSize
        };

        setBetHistory(betEntries);
        setAnalytics(analyticsData);

        console.log('📊 Bet Analytics:', analyticsData);
        console.log(` Win Rate: ${winRate.toFixed(1)}% (${totalWins}W/${totalLosses}L)`);

      } catch (err) {
        console.error('❌ Error fetching bet history:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch bet history');
      } finally {
        setLoading(false);
      }
    };

    fetchBetHistory();
  }, [client, publicKey, markets.length]); // Re-run when markets update

  return { betHistory, analytics, loading, error };
}