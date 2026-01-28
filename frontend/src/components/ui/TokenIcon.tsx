"use client";

import React from 'react';

interface TokenIconProps {
  symbol: string;
  size?: number;
  className?: string;
}

export function TokenIcon({ symbol, size = 20, className = '' }: TokenIconProps) {
  // Map symbols to their CoinGecko image URLs
  const getTokenImageUrl = (tokenSymbol: string): string => {
    const normalizedSymbol = tokenSymbol.toUpperCase();

    // CoinGecko public image URLs for major cryptocurrencies
    const tokenUrls: Record<string, string> = {
      'SOL': 'https://coin-images.coingecko.com/coins/images/4128/small/solana.png',
      'SOLANA': 'https://coin-images.coingecko.com/coins/images/4128/small/solana.png',
      'BTC': 'https://coin-images.coingecko.com/coins/images/1/small/bitcoin.png',
      'BITCOIN': 'https://coin-images.coingecko.com/coins/images/1/small/bitcoin.png',
      'ETH': 'https://coin-images.coingecko.com/coins/images/279/small/ethereum.png',
      'ETHEREUM': 'https://coin-images.coingecko.com/coins/images/279/small/ethereum.png',
      'USDC': 'https://coin-images.coingecko.com/coins/images/6319/small/USD_Coin_icon.png',
      'USDT': 'https://coin-images.coingecko.com/coins/images/325/small/Tether.png',
      'BONK': 'https://coin-images.coingecko.com/coins/images/28600/small/bonk.jpg',
      'WIF': 'https://coin-images.coingecko.com/coins/images/33767/small/dogwifhat.jpg',
      'PEPE': 'https://coin-images.coingecko.com/coins/images/29850/small/pepe-token.jpeg',
      'DOGE': 'https://coin-images.coingecko.com/coins/images/5/small/dogecoin.png',
      'SHIB': 'https://coin-images.coingecko.com/coins/images/11939/small/shiba.png',
      'RAY': 'https://coin-images.coingecko.com/coins/images/13928/small/PSigc4ie_400x400.jpg',
      'ORCA': 'https://coin-images.coingecko.com/coins/images/17547/small/Orca_Logo.png',
      'JUPITER': 'https://coin-images.coingecko.com/coins/images/34188/small/jup.png',
      'JUP': 'https://coin-images.coingecko.com/coins/images/34188/small/jup.png'
    };

    return tokenUrls[normalizedSymbol] || tokenUrls['SOL']; // Fallback to SOL
  };

  const getFallbackIcon = (tokenSymbol: string): string => {
    const normalizedSymbol = tokenSymbol.toUpperCase();

    // Unicode symbols as fallback
    const fallbackIcons: Record<string, string> = {
      'SOL': '◉',
      'SOLANA': '◉',
      'BTC': '₿',
      'BITCOIN': '₿',
      'ETH': 'Ξ',
      'ETHEREUM': 'Ξ',
      'USDC': '$',
      'USDT': '$',
      'BONK': '🐕',
      'WIF': '🐕',
      'PEPE': '🐸',
      'DOGE': '🐕',
      'SHIB': '🐕',
      'RAY': '⚡',
      'ORCA': '🐋',
      'JUPITER': '♃',
      'JUP': '♃'
    };

    return fallbackIcons[normalizedSymbol] || '○';
  };

  const [imageError, setImageError] = React.useState(false);
  const [imageLoaded, setImageLoaded] = React.useState(false);

  const imageUrl = getTokenImageUrl(symbol);
  const fallbackIcon = getFallbackIcon(symbol);

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        backgroundColor: imageError ? 'transparent' : '#1a1a1a',
        position: 'relative',
        overflow: 'hidden'
      }}
      className={className}
    >
      {!imageError && (
        <>
          <img
            src={imageUrl}
            alt={symbol}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              borderRadius: '50%',
              display: imageLoaded ? 'block' : 'none'
            }}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
          {!imageLoaded && (
            <div
              style={{
                width: '100%',
                height: '100%',
                backgroundColor: '#374151',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: `${size * 0.4}px`,
                color: '#9ca3af'
              }}
            >
              ⟳
            </div>
          )}
        </>
      )}
      {imageError && (
        <span
          style={{
            fontSize: `${size * 0.6}px`,
            fontWeight: 'bold',
            color: '#ffffff'
          }}
        >
          {fallbackIcon}
        </span>
      )}
    </div>
  );
}

// Specific preset sizes for common use cases
export function SmallTokenIcon({ symbol }: { symbol: string }) {
  return <TokenIcon symbol={symbol} size={16} />;
}

export function MediumTokenIcon({ symbol }: { symbol: string }) {
  return <TokenIcon symbol={symbol} size={24} />;
}

export function LargeTokenIcon({ symbol }: { symbol: string }) {
  return <TokenIcon symbol={symbol} size={32} />;
}