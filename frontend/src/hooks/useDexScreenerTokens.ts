"use client";

import { useState, useEffect } from 'react';

interface DexScreenerToken {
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
  priceUsd?: string;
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
    usd?: number;
    base: number;
    quote: number;
  };
  fdv?: number;
  marketCap?: number;
}

interface MemeToken {
  address: string;
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  volume24h: number;
  marketCap: number;
  logoUri: string;
  isMeme: boolean;
  pairAddress?: string;
  liquidity?: number;
}

interface UseDexScreenerTokensReturn {
  memeTokens: MemeToken[];
  loading: boolean;
  error: string | null;
  refreshTokens: () => Promise<void>;
}

// Solana meme token addresses
const SOLANA_MEME_TOKENS = [
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // BONK
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', // WIF
  'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', // PEPE
  'A8C3xuqscfmyLrte3VmTqrAq8kgMASius9AFNANwpump', // PNUT
  '5LafQUrVco6o7KMz42eqzEuqrQjCp9roXNp5GFX2XjQD', // BOME
  'GJAFwWjJ3vnTsrQVabjBVK2TYB1YtRCQXRDfDgUnpump', // WEN
  'MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5', // MEW
  'ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82', // BODEN
  'SHDWyBxihqiCj6YekG2GUr7wqKLeLAMK1gHZck9pL6y', // SHDW
];

const TOKEN_METADATA: Record<string, { name: string; symbol: string; logoUri: string }> = {
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263': {
    name: 'Bonk',
    symbol: 'BONK',
    logoUri: 'https://coin-images.coingecko.com/coins/images/28600/small/bonk.jpg'
  },
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm': {
    name: 'dogwifhat',
    symbol: 'WIF',
    logoUri: 'https://coin-images.coingecko.com/coins/images/33767/small/dogwifhat.jpg'
  },
  'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3': {
    name: 'Pepe',
    symbol: 'PEPE',
    logoUri: 'https://coin-images.coingecko.com/coins/images/29850/small/pepe-token.jpeg'
  },
  'A8C3xuqscfmyLrte3VmTqrAq8kgMASius9AFNANwpump': {
    name: 'Peanut the Squirrel',
    symbol: 'PNUT',
    logoUri: 'https://coin-images.coingecko.com/coins/images/33251/small/pnut.png'
  },
  '5LafQUrVco6o7KMz42eqzEuqrQjCp9roXNp5GFX2XjQD': {
    name: 'Book of Meme',
    symbol: 'BOME',
    logoUri: 'https://coin-images.coingecko.com/coins/images/35113/small/bome.png'
  },
  'GJAFwWjJ3vnTsrQVabjBVK2TYB1YtRCQXRDfDgUnpump': {
    name: 'Wen',
    symbol: 'WEN',
    logoUri: 'https://coin-images.coingecko.com/coins/images/34478/small/wen.png'
  },
  'MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5': {
    name: 'Cat in a Dogs World',
    symbol: 'MEW',
    logoUri: 'https://coin-images.coingecko.com/coins/images/36478/small/mew.jpg'
  },
  'ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82': {
    name: 'Jeo Boden',
    symbol: 'BODEN',
    logoUri: 'https://coin-images.coingecko.com/coins/images/35815/small/boden.jpg'
  },
  'SHDWyBxihqiCj6YekG2GUr7wqKLeLAMK1gHZck9pL6y': {
    name: 'Shadow Token',
    symbol: 'SHDW',
    logoUri: 'https://coin-images.coingecko.com/coins/images/22390/small/shdw.png'
  }
};

export function useDexScreenerTokens(): UseDexScreenerTokensReturn {
  const [memeTokens, setMemeTokens] = useState<MemeToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTokensFromDexScreener = async (): Promise<MemeToken[]> => {
    const tokenList: MemeToken[] = [];

    // Fetch data for each token from DexScreener
    for (const tokenAddress of SOLANA_MEME_TOKENS) {
      try {
        const response = await fetch(
          `https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`,
          {
            method: 'GET',
            headers: {
              'Accept': 'application/json',
            },
          }
        );

        if (response.ok) {
          const data = await response.json();
          const pairs = data.pairs || [];

          if (pairs.length > 0) {
            // Find the most liquid pair (usually the main trading pair)
            const mainPair = pairs.reduce((best: DexScreenerToken, current: DexScreenerToken) =>
              (current.liquidity?.usd || 0) > (best.liquidity?.usd || 0) ? current : best
            );

            const metadata = TOKEN_METADATA[tokenAddress];
            if (metadata && mainPair.priceUsd) {
              tokenList.push({
                address: tokenAddress,
                symbol: metadata.symbol,
                name: metadata.name,
                price: parseFloat(mainPair.priceUsd),
                change24h: mainPair.priceChange?.h24 || 0,
                volume24h: mainPair.volume?.h24 || 0,
                marketCap: mainPair.marketCap || mainPair.fdv || 0,
                logoUri: metadata.logoUri,
                isMeme: true,
                pairAddress: mainPair.pairAddress,
                liquidity: mainPair.liquidity?.usd || 0
              });
            }
          }
        }

        // Rate limiting to avoid being blocked
        await new Promise(resolve => setTimeout(resolve, 200));

      } catch (err) {
        console.warn(`Failed to fetch data for ${tokenAddress}:`, err);
      }
    }

    return tokenList;
  };

  const refreshTokens = async () => {
    setLoading(true);
    setError(null);

    try {
      const tokens = await fetchTokensFromDexScreener();

      if (tokens.length > 0) {
        // Sort by market cap (descending)
        tokens.sort((a, b) => b.marketCap - a.marketCap);
        setMemeTokens(tokens);
      } else {
        // Fallback to mock data if DexScreener fails
        const fallbackTokens: MemeToken[] = SOLANA_MEME_TOKENS.slice(0, 6).map(address => {
          const metadata = TOKEN_METADATA[address];
          return {
            address,
            symbol: metadata?.symbol || 'UNKNOWN',
            name: metadata?.name || 'Unknown Token',
            price: Math.random() * 0.1 + 0.001,
            change24h: (Math.random() - 0.5) * 20,
            volume24h: Math.random() * 1000000 + 100000,
            marketCap: Math.random() * 500000000 + 50000000,
            logoUri: metadata?.logoUri || '',
            isMeme: true
          };
        });

        setMemeTokens(fallbackTokens);
      }

    } catch (err) {
      console.error('Error fetching tokens from DexScreener:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch token data');

      // Final fallback
      const emergencyTokens: MemeToken[] = [
        {
          address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
          symbol: 'BONK',
          name: 'Bonk',
          price: 0.000024,
          change24h: 5.2,
          volume24h: 2500000,
          marketCap: 1800000000,
          logoUri: 'https://coin-images.coingecko.com/coins/images/28600/small/bonk.jpg',
          isMeme: true
        },
        {
          address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
          symbol: 'WIF',
          name: 'dogwifhat',
          price: 0.125,
          change24h: -2.8,
          volume24h: 1800000,
          marketCap: 1250000000,
          logoUri: 'https://coin-images.coingecko.com/coins/images/33767/small/dogwifhat.jpg',
          isMeme: true
        }
      ];

      setMemeTokens(emergencyTokens);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshTokens();

    // Smart refresh: only refresh if we have no tokens or periodically for price updates
    const interval = setInterval(() => {
      // Only refresh if we have tokens to update prices, otherwise stop
      if (memeTokens.length > 0) {
        refreshTokens();
      }
    }, 60000); // Reduced to every minute, and stops if no tokens

    return () => clearInterval(interval);
  }, [memeTokens.length]);

  return { memeTokens, loading, error, refreshTokens };
}

// Hook to get a specific token by address
export function useDexScreenerToken(address: string) {
  const { memeTokens, loading, error } = useDexScreenerTokens();

  const token = memeTokens.find(t => t.address === address);

  return { token: token || null, loading, error };
}