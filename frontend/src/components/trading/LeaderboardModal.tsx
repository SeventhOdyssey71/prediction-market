"use client";

import React, { useState, useEffect } from 'react';
import { X, Trophy, TrendingUp, TrendingDown, Copy, ExternalLink, Activity } from 'lucide-react';
import { useWalletLeaderboard } from '@/hooks/useSolanaHistory';

interface LeaderboardEntry {
  rank: number;
  wallet: string;
  totalTransactions: number;
  successRate: number;
  totalVolume: number;
  score: number;
  lastActive: number;
}

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Featured wallets for analysis - real Solana addresses
const FEATURED_WALLETS = [
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', // Known SOL address
  'GThUX1Atko4tqhN2NaiTazWSeFWMuiUidhzxMf42L8cH', // Known DeFi address
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC mint address
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', // Random wallet
  '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', // Random wallet
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // Bonk token
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', // Raydium
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // Token Program
];

export function LeaderboardModal({ isOpen, onClose }: LeaderboardModalProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | 'all'>('7d');

  // Use the real wallet leaderboard hook
  const { leaderboard: walletData, loading, error } = useWalletLeaderboard(
    isOpen ? FEATURED_WALLETS : []
  );

  useEffect(() => {
    // Transform the wallet analytics data into leaderboard entries
    const transformedData: LeaderboardEntry[] = walletData.map((entry, index) => ({
      rank: index + 1,
      wallet: entry.wallet,
      totalTransactions: entry.analytics.totalTransactions,
      successRate: entry.analytics.successRate,
      totalVolume: entry.analytics.totalVolume,
      score: entry.score,
      lastActive: entry.analytics.lastActivity || Date.now()
    }));

    setLeaderboard(transformedData);
  }, [walletData]);

  const copyWallet = async (wallet: string) => {
    await navigator.clipboard.writeText(wallet);
  };

  const openExplorer = (wallet: string) => {
    window.open(`https://explorer.solana.com/address/${wallet}`, '_blank');
  };

  const formatWallet = (wallet: string) => {
    return `${wallet.slice(0, 6)}...${wallet.slice(-4)}`;
  };

  const formatVolume = (volume: number) => {
    if (volume === 0) return '0.00 SOL';
    if (volume < 0.01) return '<0.01 SOL';
    return `${volume.toFixed(2)} SOL`;
  };

  const getTimeAgo = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    return 'Just now';
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#000000',
          border: '1px solid #374151',
          borderRadius: '12px',
          padding: '24px',
          maxWidth: '800px',
          width: '100%',
          maxHeight: '80vh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Trophy style={{ width: '24px', height: '24px', color: '#10b981' }} />
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', color: '#ffffff', margin: 0 }}>Leaderboard</h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#9ca3af',
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            <X style={{ width: '20px', height: '20px' }} />
          </button>
        </div>

        {/* Timeframe Selector */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
          {(['7d', '30d', 'all'] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #374151',
                backgroundColor: timeframe === tf ? '#10b981' : 'transparent',
                color: timeframe === tf ? '#000000' : '#9ca3af',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer'
              }}
            >
              {tf.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '40px', color: '#9ca3af' }}>
              Loading leaderboard...
            </div>
          )}

          {error && (
            <div style={{ textAlign: 'center', padding: '40px', color: '#ef4444' }}>
              {error}
            </div>
          )}

          {!loading && !error && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* Header Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '40px 1fr 80px 80px 100px 80px 80px',
                  gap: '12px',
                  padding: '12px',
                  fontSize: '12px',
                  fontWeight: '500',
                  color: '#9ca3af',
                  borderBottom: '1px solid #374151'
                }}
              >
                <div>Rank</div>
                <div>Wallet</div>
                <div>TXs</div>
                <div>Success Rate</div>
                <div>Volume</div>
                <div>Score</div>
                <div>Last Active</div>
              </div>

              {/* Leaderboard Entries */}
              {leaderboard.map((entry) => (
                <div
                  key={entry.wallet}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '40px 1fr 80px 80px 100px 80px 80px',
                    gap: '12px',
                    padding: '12px',
                    fontSize: '13px',
                    backgroundColor: entry.rank <= 3 ? 'rgba(16, 185, 129, 0.05)' : 'transparent',
                    border: entry.rank <= 3 ? '1px solid rgba(16, 185, 129, 0.2)' : '1px solid transparent',
                    borderRadius: '6px',
                    alignItems: 'center'
                  }}
                >
                  {/* Rank */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {entry.rank <= 3 && (
                      <Trophy
                        style={{
                          width: '14px',
                          height: '14px',
                          color: entry.rank === 1 ? '#ffd700' : entry.rank === 2 ? '#c0c0c0' : '#cd7f32'
                        }}
                      />
                    )}
                    <span style={{ fontWeight: '500', color: '#ffffff' }}>#{entry.rank}</span>
                  </div>

                  {/* Wallet */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontFamily: 'monospace', color: '#ffffff' }}>{formatWallet(entry.wallet)}</span>
                    <button
                      onClick={() => copyWallet(entry.wallet)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}
                    >
                      <Copy style={{ width: '12px', height: '12px', color: '#9ca3af' }} />
                    </button>
                    <button
                      onClick={() => openExplorer(entry.wallet)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}
                    >
                      <ExternalLink style={{ width: '12px', height: '12px', color: '#9ca3af' }} />
                    </button>
                  </div>

                  {/* Stats */}
                  <div style={{ color: '#d1d5db', textAlign: 'right' }}>{entry.totalTransactions}</div>
                  <div style={{ color: entry.successRate >= 80 ? '#10b981' : entry.successRate >= 60 ? '#f59e0b' : '#ef4444', textAlign: 'right' }}>
                    {entry.successRate.toFixed(1)}%
                  </div>
                  <div style={{ color: '#d1d5db', textAlign: 'right' }}>{formatVolume(entry.totalVolume)}</div>

                  {/* Score */}
                  <div
                    style={{
                      color: '#3b82f6',
                      fontWeight: '500',
                      textAlign: 'right',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '4px'
                    }}
                  >
                    <Activity style={{ width: '12px', height: '12px' }} />
                    {entry.score.toFixed(1)}
                  </div>

                  {/* Last Active */}
                  <div style={{ color: '#9ca3af', textAlign: 'right', fontSize: '11px' }}>
                    {getTimeAgo(entry.lastActive)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}