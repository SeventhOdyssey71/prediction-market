"use client";

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';

export interface RealBet {
  id: string;
  marketId: string;
  user: string;
  side: 'up' | 'down';
  amount: number; // SOL amount
  signature: string;
  timestamp: number;
  status: 'active' | 'won' | 'lost' | 'claimed';
  payout?: number;
}

export interface PoolData {
  marketId: string;
  totalPool: number; // SOL
  upPool: number; // SOL
  downPool: number; // SOL
  upBettors: number;
  downBettors: number;
  upBets: RealBet[];
  downBets: RealBet[];
}

export function useRealBets() {
  const { publicKey, connected } = useWallet();
  const [userBets, setUserBets] = useState<RealBet[]>([]);
  const [poolData, setPoolData] = useState<Map<string, PoolData>>(new Map());
  const [isLoading, setIsLoading] = useState(false);

  // Fetch user's active bets
  const fetchUserBets = async () => {
    if (!connected || !publicKey) {
      setUserBets([]);
      return;
    }

    try {
      setIsLoading(true);

      // Fetch from working API
      const response = await fetch(`/api/markets/working/bet?walletAddress=${publicKey.toString()}`);

      if (response.ok) {
        const data = await response.json();
        console.log('📊 Fetched user real bets:', data);

        if (data.success && data.allBets) {
          // Flatten all bets for this user across all markets
          const allUserBets: RealBet[] = [];

          Object.entries(data.allBets as Record<string, any[]>).forEach(([marketId, bets]) => {
            bets.forEach((bet: any) => {
              if (bet.walletAddress === publicKey.toString()) {
                allUserBets.push({
                  id: bet.signature || `${bet.timestamp}-${bet.side}`,
                  marketId: marketId,
                  user: bet.walletAddress,
                  side: bet.side.toLowerCase() as 'up' | 'down',
                  amount: bet.amount,
                  signature: bet.signature,
                  timestamp: bet.timestamp,
                  status: 'active', // Default to active, will be updated by resolution logic
                  payout: undefined
                });
              }
            });
          });

          setUserBets(allUserBets);
        }
      }
    } catch (error) {
      console.error('❌ Error fetching user bets:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch pool data for all markets
  const fetchPoolData = async () => {
    try {
      const response = await fetch('/api/markets/working/bet');

      if (response.ok) {
        const data = await response.json();

        if (data.success && data.allBets) {
          const pools = new Map<string, PoolData>();

          Object.entries(data.allBets as Record<string, any[]>).forEach(([marketId, bets]) => {
            const upBets = bets.filter(bet => bet.side === 'up');
            const downBets = bets.filter(bet => bet.side === 'down');

            const upPool = upBets.reduce((sum, bet) => sum + bet.amount, 0);
            const downPool = downBets.reduce((sum, bet) => sum + bet.amount, 0);

            pools.set(marketId, {
              marketId,
              totalPool: upPool + downPool,
              upPool,
              downPool,
              upBettors: upBets.length,
              downBettors: downBets.length,
              upBets: upBets.map(bet => ({
                id: bet.signature || `${bet.timestamp}-${bet.side}`,
                marketId,
                user: bet.walletAddress,
                side: bet.side.toLowerCase() as 'up' | 'down',
                amount: bet.amount,
                signature: bet.signature,
                timestamp: bet.timestamp,
                status: 'active',
                payout: undefined
              })),
              downBets: downBets.map(bet => ({
                id: bet.signature || `${bet.timestamp}-${bet.side}`,
                marketId,
                user: bet.walletAddress,
                side: bet.side.toLowerCase() as 'up' | 'down',
                amount: bet.amount,
                signature: bet.signature,
                timestamp: bet.timestamp,
                status: 'active',
                payout: undefined
              }))
            });
          });

          setPoolData(pools);
          console.log('📊 Updated pool data:', pools);
        }
      }
    } catch (error) {
      console.error('❌ Error fetching pool data:', error);
    }
  };

  // Add new bet to local state immediately for UI responsiveness
  const addBet = (marketId: string, side: 'up' | 'down', amount: number, signature: string) => {
    const newBet: RealBet = {
      id: signature,
      marketId,
      user: publicKey?.toString() || '',
      side,
      amount,
      signature,
      timestamp: Math.floor(Date.now() / 1000),
      status: 'active',
      payout: undefined
    };

    // Add to user bets
    setUserBets(prev => [...prev, newBet]);

    // Update pool data
    setPoolData(prev => {
      const newPoolData = new Map(prev);
      const existingPool = newPoolData.get(marketId) || {
        marketId,
        totalPool: 0,
        upPool: 0,
        downPool: 0,
        upBettors: 0,
        downBettors: 0,
        upBets: [],
        downBets: []
      };

      if (side === 'up') {
        existingPool.upPool += amount;
        existingPool.upBettors += 1;
        existingPool.upBets.push(newBet);
      } else {
        existingPool.downPool += amount;
        existingPool.downBettors += 1;
        existingPool.downBets.push(newBet);
      }

      existingPool.totalPool = existingPool.upPool + existingPool.downPool;
      newPoolData.set(marketId, existingPool);

      return newPoolData;
    });

    console.log(`📈 Added bet to local state: ${side.toUpperCase()} ${amount} SOL on ${marketId}`);
  };

  // Refresh data
  const refreshData = async () => {
    await Promise.all([
      fetchUserBets(),
      fetchPoolData()
    ]);
  };

  // Auto-refresh on wallet connection change
  useEffect(() => {
    if (connected) {
      refreshData();

      // Set up periodic refresh every 30 seconds
      const interval = setInterval(refreshData, 30000);
      return () => clearInterval(interval);
    } else {
      setUserBets([]);
      setPoolData(new Map());
    }
  }, [connected, publicKey]);

  return {
    userBets,
    poolData,
    isLoading,
    addBet,
    refreshData,
    getPoolForMarket: (marketId: string) => poolData.get(marketId) || null
  };
}