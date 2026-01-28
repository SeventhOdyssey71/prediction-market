"use client";

import { useState, useEffect } from 'react';

interface PriceData {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  marketCap: number;
  lastUpdate: number;
}

interface UsePricesReturn {
  prices: Record<string, PriceData>;
  loading: boolean;
  error: string | null;
}

// CoinGecko API for free real price data
const COINGECKO_API = 'https://api.coingecko.com/api/v3';

const SYMBOL_MAP: Record<string, string> = {
  'SOL/USD': 'solana',
  'BTC/USD': 'bitcoin',
  'ETH/USD': 'ethereum',
  'SOLANA': 'solana',
  'BITCOIN': 'bitcoin',
  'ETHEREUM': 'ethereum'
};

export function useRealPrices(symbols: string[]): UsePricesReturn {
  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const fetchPrices = async () => {
      try {
        setLoading(true);
        setError(null);

        // Convert symbols to CoinGecko IDs
        const coinIds = symbols
          .map(symbol => SYMBOL_MAP[symbol.toUpperCase()] || SYMBOL_MAP[symbol])
          .filter(Boolean)
          .join(',');

        if (!coinIds) {
          throw new Error('No valid symbols provided');
        }

        const response = await fetch(
          `${COINGECKO_API}/simple/price?ids=${coinIds}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true&include_last_updated_at=true`
        );

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        if (!isMounted) return;

        const newPrices: Record<string, PriceData> = {};

        // Map response back to original symbols
        symbols.forEach(symbol => {
          const coinId = SYMBOL_MAP[symbol.toUpperCase()] || SYMBOL_MAP[symbol];
          if (coinId && data[coinId]) {
            const coinData = data[coinId];
            newPrices[symbol] = {
              symbol,
              price: coinData.usd || 0,
              change24h: coinData.usd_24h_change || 0,
              volume24h: coinData.usd_24h_vol || 0,
              marketCap: coinData.usd_market_cap || 0,
              lastUpdate: coinData.last_updated_at || Date.now() / 1000
            };
          }
        });

        setPrices(newPrices);
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to fetch prices');
          console.error('Error fetching prices:', err);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchPrices();

    // Update prices every 30 seconds
    const interval = setInterval(fetchPrices, 30000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [symbols.join(',')]);

  return { prices, loading, error };
}

// Hook for a single price
export function useRealPrice(symbol: string) {
  const { prices, loading, error } = useRealPrices([symbol]);
  return {
    price: prices[symbol] || null,
    loading,
    error
  };
}