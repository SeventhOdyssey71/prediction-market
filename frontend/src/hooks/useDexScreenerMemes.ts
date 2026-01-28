"use client";

import { useState, useEffect } from 'react';

export interface DexScreenerToken {
  contractAddress: string;
  symbol: string;
  name: string;
  price: number;
  priceChange24h: number;
  volume24h: number;
  logoURI?: string;
  marketCap?: number;
  liquidityUsd?: number;
  pairAddress?: string;
  dexId?: string;
  chainId?: string;
}

export interface DexScreenerPair {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  quoteToken: {
    address: string;
    name: string;
    symbol: string;
  };
  priceNative: string;
  priceUsd: string;
  txns: {
    m5: { buys: number; sells: number };
    h1: { buys: number; sells: number };
    h6: { buys: number; sells: number };
    h24: { buys: number; sells: number };
  };
  volume: {
    h24: number;
    h6: number;
    h1: number;
    m5: number;
  };
  priceChange: {
    m5: number;
    h1: number;
    h6: number;
    h24: number;
  };
  liquidity?: {
    usd: number;
    base: number;
    quote: number;
  };
  fdv: number;
  marketCap: number;
  info?: {
    imageUrl?: string;
    websites?: { label: string; url: string }[];
    socials?: { type: string; url: string }[];
  };
}

const POPULAR_MEME_ADDRESSES = [
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // Bonk
];

export function useDexScreenerMemes() {
  const [memeTokens, setMemeTokens] = useState<DexScreenerToken[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch meme token data from DexScreener
  const fetchMemeTokens = async (addresses: string[] = POPULAR_MEME_ADDRESSES) => {
    setIsLoading(true);
    setError(null);

    try {
      console.log('🔍 Fetching meme tokens from DexScreener...');

      // Fetch data for multiple tokens
      const promises = addresses.map(async (address) => {
        try {
          const response = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${address}`);
          if (!response.ok) {
            console.warn(`Failed to fetch data for ${address}`);
            return null;
          }

          const data = await response.json();

          if (data.pairs && data.pairs.length > 0) {
            // Get the most liquid pair
            const bestPair = data.pairs.reduce((best: DexScreenerPair, current: DexScreenerPair) => {
              const bestLiquidity = best.liquidity?.usd || 0;
              const currentLiquidity = current.liquidity?.usd || 0;
              return currentLiquidity > bestLiquidity ? current : best;
            });

            const token: DexScreenerToken = {
              contractAddress: address,
              symbol: bestPair.baseToken.symbol,
              name: bestPair.baseToken.name,
              price: parseFloat(bestPair.priceUsd) || 0,
              priceChange24h: bestPair.priceChange?.h24 || 0,
              volume24h: bestPair.volume?.h24 || 0,
              marketCap: bestPair.marketCap || 0,
              liquidityUsd: bestPair.liquidity?.usd || 0,
              logoURI: bestPair.info?.imageUrl,
              pairAddress: bestPair.pairAddress,
              dexId: bestPair.dexId,
              chainId: bestPair.chainId
            };

            console.log(`📊 Fetched ${token.symbol}: $${token.price.toFixed(6)} (${token.priceChange24h.toFixed(2)}%)`);
            return token;
          }

          return null;
        } catch (error) {
          console.warn(`Error fetching ${address}:`, error);
          return null;
        }
      });

      const results = await Promise.all(promises);
      const validTokens = results.filter((token): token is DexScreenerToken => token !== null);

      // Sort by volume (most active first)
      validTokens.sort((a, b) => b.volume24h - a.volume24h);

      setMemeTokens(validTokens);
      console.log(` Successfully fetched ${validTokens.length} meme tokens`);

    } catch (error) {
      console.error('❌ Error fetching meme tokens:', error);
      setError(error instanceof Error ? error.message : 'Unknown error');
    } finally {
      setIsLoading(false);
    }
  };

  // Get chart data for a specific token
  const getTokenChartData = async (tokenAddress: string): Promise<any> => {
    try {
      const response = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
      if (!response.ok) throw new Error('Failed to fetch chart data');

      const data = await response.json();
      return data.pairs?.[0] || null;
    } catch (error) {
      console.error(`Error fetching chart data for ${tokenAddress}:`, error);
      return null;
    }
  };

  // Add a custom meme token
  const addCustomToken = async (tokenAddress: string): Promise<boolean> => {
    try {
      console.log(`🔍 Adding custom meme token: ${tokenAddress}`);

      const response = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
      if (!response.ok) {
        throw new Error('Token not found on DexScreener');
      }

      const data = await response.json();

      if (data.pairs && data.pairs.length > 0) {
        const bestPair = data.pairs.reduce((best: DexScreenerPair, current: DexScreenerPair) => {
          const bestLiquidity = best.liquidity?.usd || 0;
          const currentLiquidity = current.liquidity?.usd || 0;
          return currentLiquidity > bestLiquidity ? current : best;
        });

        const newToken: DexScreenerToken = {
          contractAddress: tokenAddress,
          symbol: bestPair.baseToken.symbol,
          name: bestPair.baseToken.name,
          price: parseFloat(bestPair.priceUsd) || 0,
          priceChange24h: bestPair.priceChange?.h24 || 0,
          volume24h: bestPair.volume?.h24 || 0,
          marketCap: bestPair.marketCap || 0,
          liquidityUsd: bestPair.liquidity?.usd || 0,
          logoURI: bestPair.info?.imageUrl,
          pairAddress: bestPair.pairAddress,
          dexId: bestPair.dexId,
          chainId: bestPair.chainId
        };

        // Add to existing tokens (avoid duplicates)
        setMemeTokens(prev => {
          const exists = prev.some(token => token.contractAddress === tokenAddress);
          if (exists) return prev;
          return [newToken, ...prev];
        });

        console.log(` Successfully added ${newToken.symbol}`);
        return true;
      }

      throw new Error('No trading pairs found for this token');
    } catch (error) {
      console.error(`❌ Error adding custom token ${tokenAddress}:`, error);
      setError(error instanceof Error ? error.message : 'Failed to add token');
      return false;
    }
  };

  // Search for meme tokens by query
  const searchTokens = async (query: string): Promise<DexScreenerToken[]> => {
    try {
      // For demo, we'll search within existing tokens
      // In production, you might use DexScreener's search API
      const filtered = memeTokens.filter(token =>
        token.symbol.toLowerCase().includes(query.toLowerCase()) ||
        token.name.toLowerCase().includes(query.toLowerCase())
      );
      return filtered;
    } catch (error) {
      console.error('Error searching tokens:', error);
      return [];
    }
  };

  // Auto-refresh every 60 seconds
  useEffect(() => {
    fetchMemeTokens();

    const interval = setInterval(() => {
      if (memeTokens.length > 0) {
        const addresses = memeTokens.map(token => token.contractAddress);
        fetchMemeTokens(addresses);
      }
    }, 60000); // Refresh every minute

    return () => clearInterval(interval);
  }, []);

  return {
    memeTokens,
    isLoading,
    error,
    fetchMemeTokens,
    addCustomToken,
    searchTokens,
    getTokenChartData,
    refreshTokens: () => fetchMemeTokens(memeTokens.map(t => t.contractAddress))
  };
}