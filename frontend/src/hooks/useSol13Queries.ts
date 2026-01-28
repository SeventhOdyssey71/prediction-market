"use client";

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PublicKey } from '@solana/web3.js';
import { Sol13Client, Sol13Market, Sol13Config } from '@/lib/sol13-client';
import { useMemo } from 'react';

// Query keys for consistent caching
export const sol13QueryKeys = {
  all: ['sol13'] as const,
  config: () => [...sol13QueryKeys.all, 'config'] as const,
  markets: () => [...sol13QueryKeys.all, 'markets'] as const,
  market: (publicKey: string) => [...sol13QueryKeys.all, 'market', publicKey] as const,
  userPositions: (userPublicKey: string) => [...sol13QueryKeys.all, 'userPositions', userPublicKey] as const,
  userPosition: (marketPublicKey: string, userPublicKey: string) =>
    [...sol13QueryKeys.all, 'userPosition', marketPublicKey, userPublicKey] as const,
};

// Hook for Sol13 config
export function useSol13Config(client: Sol13Client | null) {
  return useQuery({
    queryKey: sol13QueryKeys.config(),
    queryFn: async () => {
      if (!client) throw new Error('Sol13 client not available');
      return await client.getConfig();
    },
    enabled: !!client,
    staleTime: 60 * 1000, // Config changes rarely - 1 minute
    gcTime: 5 * 60 * 1000, // Keep in cache for 5 minutes
    retry: 2,
  });
}

// Hook for all markets
export function useSol13Markets(client: Sol13Client | null) {
  return useQuery({
    queryKey: sol13QueryKeys.markets(),
    queryFn: async () => {
      if (!client) throw new Error('Sol13 client not available');
      const markets = await client.getAllMarkets();

      if (process.env.NODE_ENV === 'development' && markets && markets.length > 0) {
        console.debug(`📈 [TanStack Query] Loaded ${markets.length} markets from Sol13`);
      }

      return markets || [];
    },
    enabled: !!client,
    staleTime: 30 * 1000, // 30 seconds - data is fresh for longer
    gcTime: 5 * 60 * 1000,
    retry: (failureCount, error) => {
      // Only retry network errors, not RPC errors
      if (failureCount >= 2) return false;
      return !error?.message?.includes('RPC');
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      // Smart refetch: only auto-refresh if we have no markets or there are active markets
      if (!data || data.length === 0) return 60 * 1000; // Slower when no markets

      const now = Math.floor(Date.now() / 1000);
      const hasActiveMarkets = data.some(market =>
        market.state === 'Open' && now < market.endTs
      );

      return hasActiveMarkets ? 30 * 1000 : false; // Stop auto-refresh when no active markets
    },
  });
}

// Hook for active markets (derived data)
export function useActiveSol13Markets(client: Sol13Client | null) {
  const { data: markets = [], ...rest } = useSol13Markets(client);

  const activeMarkets = useMemo(() => {
    const now = Math.floor(Date.now() / 1000);
    return markets.filter(market =>
      market.state === 'Open' && now < market.endTs
    );
  }, [markets]);

  return {
    data: activeMarkets,
    ...rest
  };
}

// Hook for user positions across all markets
export function useSol13UserPositions(
  client: Sol13Client | null,
  userPublicKey: PublicKey | null | undefined,
  markets: Sol13Market[]
) {
  return useQuery({
    queryKey: sol13QueryKeys.userPositions(
      userPublicKey?.toString() || 'none'
    ),
    queryFn: async () => {
      if (!client || !userPublicKey) {
        return [];
      }

      const userPositions = await Promise.allSettled(
        markets.map(async (market) => {
          try {
            const position = await client.getUserPosition(market.publicKey, userPublicKey);
            return position ? { market, position } : null;
          } catch (error) {
            // Silently handle individual position errors
            return null;
          }
        })
      );

      return userPositions
        .filter(result => result.status === 'fulfilled' && result.value)
        .map(result => (result as PromiseFulfilledResult<any>).value)
        .filter(Boolean) as { market: Sol13Market; position: any }[];
    },
    enabled: !!client && !!userPublicKey && markets.length > 0,
    staleTime: 15 * 1000, // 15 seconds - positions change less frequently
    gcTime: 2 * 60 * 1000, // Keep position data for 2 minutes
    retry: 1, // Only retry once for position data
    refetchInterval: (query) => {
      // Smart refetch: only refresh when user has active positions
      const data = query.state.data;
      if (!data || data.length === 0) return false; // Stop if no positions

      const now = Math.floor(Date.now() / 1000);
      const hasActivePositions = data.some(({ market }) =>
        market.state === 'Open' && now < market.endTs
      );

      return hasActivePositions ? 15 * 1000 : false; // Stop auto-refresh when no active positions
    },
  });
}

// Hook for invalidating queries when data changes
export function useSol13QueryInvalidation() {
  const queryClient = useQueryClient();

  const invalidateMarkets = () => {
    queryClient.invalidateQueries({ queryKey: sol13QueryKeys.markets() });
  };

  const invalidateConfig = () => {
    queryClient.invalidateQueries({ queryKey: sol13QueryKeys.config() });
  };

  const invalidateUserPositions = (userPublicKey?: string) => {
    if (userPublicKey) {
      queryClient.invalidateQueries({
        queryKey: sol13QueryKeys.userPositions(userPublicKey)
      });
    }
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: sol13QueryKeys.all });
  };

  return {
    invalidateMarkets,
    invalidateConfig,
    invalidateUserPositions,
    invalidateAll,
  };
}