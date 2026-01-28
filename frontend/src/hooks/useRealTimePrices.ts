"use client";

import { useState, useEffect, useRef } from 'react';
import { Sol13Client, PYTH_FEEDS } from '@/lib/sol13-client';

interface PriceData {
  price: number;
  change24h: number;
  expo: number;
  publishTime: number;
  symbol: string;
}

interface UseRealTimePricesReturn {
  prices: Record<string, PriceData>;
  loading: boolean;
  error: string | null;
  currentPrice: number | null; // Current price for the selected symbol
  beatPrice: number | null; // The price to beat (start price)
}

export function useRealTimePrices(
  symbols: string[],
  selectedSymbol: string,
  startPrice?: number,
  priceExpo?: number
): UseRealTimePricesReturn {
  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [beatPrice, setBeatPrice] = useState<number | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Calculate the beat price (start price formatted)
  useEffect(() => {
    if (startPrice && priceExpo) {
      const formattedStartPrice = startPrice * Math.pow(10, priceExpo);
      setBeatPrice(formattedStartPrice);
    }
  }, [startPrice, priceExpo]);

  // Fetch prices from Pyth Network
  const fetchPrices = async () => {
    try {
      const pricePromises = symbols.map(async (symbol) => {
        const feedId = PYTH_FEEDS[symbol as keyof typeof PYTH_FEEDS];
        if (!feedId) return null;

        try {
          // Add timeout to prevent hanging requests
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

          const response = await fetch(
            `https://hermes.pyth.network/api/latest_price_feeds?ids[]=0x${feedId}`,
            {
              signal: controller.signal,
              headers: {
                'Accept': 'application/json',
              }
            }
          );
          clearTimeout(timeoutId);

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }

          const data = await response.json();

          if (data && data.length > 0) {
            const feed = data[0];
            const price = parseInt(feed.price.price);
            const expo = feed.price.expo;
            const formattedPrice = price * Math.pow(10, expo);

            // Calculate 24h change (mock for now - Pyth doesn't provide this)
            const change24h = Math.random() * 10 - 5; // -5% to +5% random change

            return {
              symbol,
              price: formattedPrice,
              change24h,
              expo,
              publishTime: feed.price.publish_time,
            };
          }
        } catch (err) {
          // Enhanced error handling for network issues
          if (err instanceof TypeError && err.message === 'Failed to fetch') {
            console.warn(`Network connectivity issue for ${symbol} price feed - will retry`);
          } else {
            console.warn(`Failed to fetch price for ${symbol}:`, err);
          }
        }

        return null;
      });

      const priceResults = await Promise.all(pricePromises);
      const newPrices: Record<string, PriceData> = {};

      priceResults.forEach(priceData => {
        if (priceData) {
          newPrices[priceData.symbol] = priceData;

          // Update current price if this is the selected symbol
          if (priceData.symbol === selectedSymbol) {
            setCurrentPrice(priceData.price);
          }
        }
      });

      // Only update prices if we actually got new data or if this is the first load
      if (Object.keys(newPrices).length > 0 || Object.keys(prices).length === 0) {
        setPrices(prev => ({ ...prev, ...newPrices }));
        setError(null);
      } else {
        // If no new prices and we have existing prices, just keep the old ones
        console.info('Using cached prices due to network connectivity issues');
      }

    } catch (err) {
      // Don't set error state if we have existing prices (fallback mode)
      if (Object.keys(prices).length === 0) {
        console.error('Error fetching prices:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch prices');
      } else {
        console.warn('Price fetch failed, using cached prices');
      }
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch
  useEffect(() => {
    fetchPrices();
  }, []);

  // Set up real-time updates every 15 seconds
  useEffect(() => {
    // Clear any existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    // Set up new interval for 15-second updates (reduced from 2s to prevent 429 errors)
    intervalRef.current = setInterval(() => {
      fetchPrices();
    }, 15000);

    // Cleanup on unmount
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [symbols.join(','), selectedSymbol]); // Re-run if symbols or selectedSymbol change

  // Update current price when selected symbol or prices change
  useEffect(() => {
    if (prices[selectedSymbol]) {
      setCurrentPrice(prices[selectedSymbol].price);
    }
  }, [selectedSymbol, prices]);

  return {
    prices,
    loading,
    error,
    currentPrice,
    beatPrice
  };
}