"use client";

import React, { useEffect, useRef, useState } from 'react';
import { useSol13 } from '@/components/providers/Sol13Provider';
import { PYTH_FEEDS } from '@/lib/sol13-client';

interface PythChartProps {
  symbol: string;
  height?: number;
  assetType?: 'pyth' | 'meme';
}

interface PriceDataPoint {
  timestamp: number;
  price: number;
}

export function PythChart({
  symbol,
  height = 300,
  assetType = 'pyth',
}: PythChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [priceHistory, setPriceHistory] = useState<PriceDataPoint[]>([]);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { client } = useSol13();

  // Fetch real-time price from DexScreener for meme tokens
  const fetchMemePrice = async () => {
    try {
      // Extract base symbol from symbol like "Bonk/USD" -> "Bonk"
      const baseSymbol = symbol.split('/')[0].toLowerCase();

      // Map meme token symbols to their contract addresses
      const memeAddresses: Record<string, string> = {
        'bonk': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
      };

      const tokenAddress = memeAddresses[baseSymbol];
      if (!tokenAddress) {
        setError(`Meme token ${baseSymbol} not found`);
        return;
      }

      const response = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
      if (!response.ok) throw new Error('Failed to fetch meme token price');

      const data = await response.json();
      if (data.pairs && data.pairs.length > 0) {
        const price = parseFloat(data.pairs[0].priceUsd);
        setCurrentPrice(price);
        setError(null);
        setIsLoading(false);

        // Add to price history
        const now = Date.now();
        const newDataPoint: PriceDataPoint = {
          timestamp: now,
          price: price
        };

        setPriceHistory(prev => {
          const updated = [...prev, newDataPoint];
          // Keep only last 100 points
          return updated.slice(-100);
        });
      } else {
        throw new Error('No trading pairs found for meme token');
      }
    } catch (err) {
      console.error(`Error fetching meme price for ${symbol}:`, err);
      setError(err instanceof Error ? err.message : 'Failed to fetch meme price');
      setIsLoading(false);
    }
  };

  // Fetch real-time price from Pyth Network
  const fetchPythPrice = async () => {
    try {
      if (!client) return;

      const priceData = await client.fetchRealTimePrice(symbol as keyof typeof PYTH_FEEDS);
      if (priceData) {
        const formattedPrice = priceData.price * Math.pow(10, priceData.expo);
        setCurrentPrice(formattedPrice);
        setError(null);
        setIsLoading(false);

        // Add to price history
        const now = Date.now();
        const newDataPoint: PriceDataPoint = {
          timestamp: now,
          price: formattedPrice
        };

        setPriceHistory(prev => {
          const updated = [...prev, newDataPoint];
          // Keep last 5 minutes of data (150 points at 2-second intervals)
          return updated.slice(-150);
        });
      }
    } catch (err) {
      console.error('Failed to fetch Pyth price:', err);
      setError('Failed to fetch price data');
    }
  };

  // Initial load and setup interval for updates
  useEffect(() => {
    const fetchPrice = assetType === 'meme' ? fetchMemePrice : fetchPythPrice;

    fetchPrice(); // Initial fetch

    // Use different intervals: 2s for Pyth, 60s for meme tokens (DexScreener rate limit)
    const updateInterval = assetType === 'meme' ? 60000 : 2000;
    const interval = setInterval(() => {
      fetchPrice();
    }, updateInterval);

    return () => clearInterval(interval);
  }, [symbol, client, assetType]);

  // Draw chart
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || priceHistory.length < 2) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size for high DPI displays
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    // Clear canvas
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, rect.width, rect.height);

    // Calculate time range (last 5 minutes)
    const now = Date.now();
    const CHART_DURATION_MS = 5 * 60 * 1000; // 5 minutes
    const startTime = now - CHART_DURATION_MS;

    // Filter price history to last 5 minutes
    const recentPrices = priceHistory.filter(p => p.timestamp >= startTime);
    if (recentPrices.length < 2) return;

    // Calculate price range with padding
    const prices = recentPrices.map(p => p.price);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceRange = maxPrice - minPrice || 1; // Avoid division by zero
    const paddedMin = minPrice - (priceRange * 0.1);
    const paddedMax = maxPrice + (priceRange * 0.1);
    const paddedRange = paddedMax - paddedMin;

    // Draw grid lines
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;

    // Horizontal grid lines (price levels)
    for (let i = 0; i <= 4; i++) {
      const y = (rect.height / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(rect.width, y);
      ctx.stroke();
    }

    // Vertical grid lines (time)
    for (let i = 0; i <= 8; i++) {
      const x = (rect.width / 8) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, rect.height);
      ctx.stroke();
    }

    // Draw price line
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.beginPath();

    recentPrices.forEach((point, index) => {
      const timeProgress = (point.timestamp - startTime) / CHART_DURATION_MS;
      const x = timeProgress * rect.width;
      const y = rect.height - ((point.price - paddedMin) / paddedRange) * rect.height;

      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });

    ctx.stroke();

    // Draw current price point
    if (recentPrices.length > 0) {
      const lastPoint = recentPrices[recentPrices.length - 1];
      const timeProgress = (lastPoint.timestamp - startTime) / CHART_DURATION_MS;
      const currentX = timeProgress * rect.width;
      const currentY = rect.height - ((lastPoint.price - paddedMin) / paddedRange) * rect.height;

      // Glow effect
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(currentX, currentY, 6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Draw price labels
    ctx.fillStyle = '#9ca3af';
    ctx.font = '10px monospace';

    // Min price label
    ctx.fillText(`$${minPrice.toFixed(4)}`, 4, rect.height - 4);

    // Max price label
    ctx.fillText(`$${maxPrice.toFixed(4)}`, 4, 14);

    // Current price label
    if (currentPrice !== null) {
      ctx.fillStyle = '#10b981';
      ctx.font = '12px monospace';
      ctx.fillText(`$${currentPrice.toFixed(4)}`, rect.width - 80, 20);
    }

    // Time labels
    ctx.fillStyle = '#6b7280';
    ctx.font = '10px monospace';
    ctx.fillText('5min ago', 4, rect.height - 15);
    ctx.fillText('now', rect.width - 25, rect.height - 15);

  }, [priceHistory, currentPrice, height]);

  return (
    <div style={{
      width: '100%',
      height: `${height}px`,
      backgroundColor: '#000000',
      border: '1px solid #1a1a1a',
      borderRadius: '4px',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {error ? (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: '#ef4444',
          fontSize: '14px'
        }}>
          <div style={{ textAlign: 'center' }}>
            <div>Connection Error</div>
            <div style={{ fontSize: '12px', marginTop: '8px', color: '#9ca3af' }}>
              {error}
            </div>
          </div>
        </div>
      ) : isLoading || priceHistory.length < 2 ? (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: '#9ca3af',
          fontSize: '14px'
        }}>
          <div style={{ textAlign: 'center' }}>
            <div>Loading Pyth Data...</div>
            <div style={{ fontSize: '12px', marginTop: '8px' }}>
              Collecting real-time price feeds
            </div>
          </div>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block'
          }}
        />
      )}

      {/* Chart info overlay */}
      <div style={{
        position: 'absolute',
        top: '8px',
        left: '8px',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        padding: '4px 8px',
        borderRadius: '4px',
        fontSize: '10px',
        color: '#10b981'
      }}>
        Pyth Network • Live Feeds
      </div>

      {/* Update indicator */}
      {!isLoading && !error && (
        <div style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          backgroundColor: 'rgba(16, 185, 129, 0.2)',
          padding: '2px 6px',
          borderRadius: '10px',
          fontSize: '8px',
          color: '#10b981',
          border: '1px solid #10b981'
        }}>
          LIVE
        </div>
      )}
    </div>
  );
}