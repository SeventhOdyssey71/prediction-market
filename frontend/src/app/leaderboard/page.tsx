"use client";

import React, { useState, useEffect } from 'react';
import { ArrowLeft, Trophy, Copy, ExternalLink, Activity, Crown } from 'lucide-react';
import { useWalletLeaderboard } from '@/hooks/useSolanaHistory';
import { useRouter } from 'next/navigation';

interface LeaderboardEntry {
  rank: number;
  wallet: string;
  totalTransactions: number;
  successRate: number;
  totalVolume: number;
  score: number;
  lastActive: number;
}

export default function LeaderboardPage() {
  const router = useRouter();
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | 'all'>('7d');

  // TODO: In future, get actual wallet list from transaction history or user registry
  // For now, using empty list since we've cleared all old data with new program ID
  const { leaderboard: rawLeaderboard, loading, error } = useWalletLeaderboard([]);

  // Transform the hook data to match LeaderboardEntry interface
  const leaderboard: LeaderboardEntry[] = rawLeaderboard.map((entry, index) => ({
    rank: index + 1,
    wallet: entry.wallet,
    totalTransactions: entry.analytics.totalTransactions,
    successRate: entry.analytics.successRate,
    totalVolume: entry.analytics.totalVolume,
    score: entry.score,
    lastActive: entry.analytics.lastActivity
  }));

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
    if (volume === 0) return '0.00';
    if (volume < 0.01) return '<0.01';
    return volume.toFixed(2);
  };

  const getTimeAgo = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    return 'Just now';
  };

  const getTrophyColor = (rank: number) => {
    switch (rank) {
      case 1: return '#ffd700'; // Gold
      case 2: return '#c0c0c0'; // Silver
      case 3: return '#cd7f32'; // Bronze
      default: return '#9ca3af';
    }
  };

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown style={{ width: '20px', height: '20px', color: '#ffd700' }} />;
    if (rank <= 3) return <Trophy style={{ width: '16px', height: '16px', color: getTrophyColor(rank) }} />;
    return null;
  };

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#000000',
      padding: '20px',
      color: '#ffffff'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        marginBottom: '32px',
        maxWidth: '1200px',
        margin: '0 auto 32px auto'
      }}>
        <button
          onClick={() => router.back()}
          style={{
            background: 'none',
            border: '1px solid #374151',
            borderRadius: '8px',
            padding: '8px',
            color: '#9ca3af',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <ArrowLeft style={{ width: '20px', height: '20px' }} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Trophy style={{ width: '28px', height: '28px', color: '#ffd700' }} />
          <h1 style={{ fontSize: '28px', fontWeight: 'bold', margin: 0 }}>🏆 Leaderboard</h1>
        </div>
      </div>

      <div style={{
        maxWidth: '1200px',
        margin: '0 auto'
      }}>
        {/* Top 3 Podium */}
        {leaderboard.length >= 3 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '20px',
            marginBottom: '40px'
          }}>
            {/* 2nd Place */}
            <div style={{
              background: 'linear-gradient(145deg, #1a1a1a, #2a2a2a)',
              border: '2px solid #c0c0c0',
              borderRadius: '16px',
              padding: '24px',
              textAlign: 'center',
              marginTop: '20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                <Trophy style={{ width: '24px', height: '24px', color: '#c0c0c0' }} />
              </div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#c0c0c0', marginBottom: '8px' }}>
                2nd Place
              </div>
              <div style={{ fontFamily: 'monospace', color: '#ffffff', marginBottom: '12px' }}>
                {formatWallet(leaderboard[1].wallet)}
              </div>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#10b981', marginBottom: '4px' }}>
                +{formatVolume(leaderboard[1].totalVolume)} SOL
              </div>
              <div style={{ fontSize: '14px', color: '#9ca3af' }}>
                {leaderboard[1].successRate.toFixed(1)}% win rate
              </div>
            </div>

            {/* 1st Place */}
            <div style={{
              background: 'linear-gradient(145deg, #1a1a1a, #2a2a2a)',
              border: '2px solid #ffd700',
              borderRadius: '16px',
              padding: '24px',
              textAlign: 'center'
            }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                <Crown style={{ width: '32px', height: '32px', color: '#ffd700' }} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#ffd700', marginBottom: '8px' }}>
                👑 Champion
              </div>
              <div style={{ fontFamily: 'monospace', color: '#ffffff', marginBottom: '12px' }}>
                {formatWallet(leaderboard[0].wallet)}
              </div>
              <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#10b981', marginBottom: '4px' }}>
                +{formatVolume(leaderboard[0].totalVolume)} SOL
              </div>
              <div style={{ fontSize: '14px', color: '#9ca3af' }}>
                {leaderboard[0].successRate.toFixed(1)}% win rate
              </div>
            </div>

            {/* 3rd Place */}
            <div style={{
              background: 'linear-gradient(145deg, #1a1a1a, #2a2a2a)',
              border: '2px solid #cd7f32',
              borderRadius: '16px',
              padding: '24px',
              textAlign: 'center',
              marginTop: '20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                <Trophy style={{ width: '24px', height: '24px', color: '#cd7f32' }} />
              </div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#cd7f32', marginBottom: '8px' }}>
                3rd Place
              </div>
              <div style={{ fontFamily: 'monospace', color: '#ffffff', marginBottom: '12px' }}>
                {formatWallet(leaderboard[2].wallet)}
              </div>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#10b981', marginBottom: '4px' }}>
                +{formatVolume(leaderboard[2].totalVolume)} SOL
              </div>
              <div style={{ fontSize: '14px', color: '#9ca3af' }}>
                {leaderboard[2].successRate.toFixed(1)}% win rate
              </div>
            </div>
          </div>
        )}

        {/* Timeframe Selector */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
          {(['7d', '30d', 'all'] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              style={{
                padding: '12px 20px',
                borderRadius: '8px',
                border: '1px solid #374151',
                backgroundColor: timeframe === tf ? '#10b981' : 'transparent',
                color: timeframe === tf ? '#000000' : '#9ca3af',
                fontSize: '14px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              {tf === 'all' ? 'All Time' : tf.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{
          backgroundColor: '#1a1a1a',
          borderRadius: '12px',
          border: '1px solid #374151',
          overflow: 'hidden'
        }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '60px', color: '#9ca3af' }}>
              <div style={{ fontSize: '18px' }}>Loading leaderboard...</div>
            </div>
          )}

          {error && (
            <div style={{ textAlign: 'center', padding: '60px', color: '#ef4444' }}>
              <div style={{ fontSize: '18px' }}>{error}</div>
            </div>
          )}

          {!loading && !error && leaderboard.length === 0 && (
            <div style={{ textAlign: 'center', padding: '60px', color: '#9ca3af' }}>
              <Trophy style={{ width: '48px', height: '48px', margin: '0 auto 16px', color: '#6b7280' }} />
              <div style={{ fontSize: '20px', fontWeight: '600', marginBottom: '8px', color: '#ffffff' }}>
                Leaderboard Ready!
              </div>
              <div style={{ fontSize: '16px', marginBottom: '4px' }}>
                Start betting on markets to see rankings here.
              </div>
              <div style={{ fontSize: '14px', color: '#6b7280' }}>
                Fresh start with the cleaned platform! 🚀
              </div>
            </div>
          )}

          {!loading && !error && leaderboard.length > 0 && (
            <>
              {/* Header Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '60px 1fr 100px 120px 120px 100px 120px',
                  gap: '16px',
                  padding: '20px 24px',
                  fontSize: '14px',
                  fontWeight: '600',
                  color: '#9ca3af',
                  borderBottom: '1px solid #374151',
                  backgroundColor: '#0f0f0f'
                }}
              >
                <div>Rank</div>
                <div>Wallet</div>
                <div>Net Profit</div>
                <div>Win Rate</div>
                <div>Total Bets</div>
                <div>Wagered</div>
                <div>Actions</div>
              </div>

              {/* Leaderboard Entries */}
              <div style={{ maxHeight: '600px', overflow: 'auto' }}>
                {leaderboard.map((entry, index) => (
                  <div
                    key={entry.wallet}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '60px 1fr 100px 120px 120px 100px 120px',
                      gap: '16px',
                      padding: '20px 24px',
                      fontSize: '14px',
                      backgroundColor: entry.rank <= 3
                        ? `rgba(${entry.rank === 1 ? '255, 215, 0' : entry.rank === 2 ? '192, 192, 192' : '205, 127, 50'}, 0.05)`
                        : (index % 2 === 0 ? 'transparent' : '#111111'),
                      border: entry.rank <= 3
                        ? `1px solid rgba(${entry.rank === 1 ? '255, 215, 0' : entry.rank === 2 ? '192, 192, 192' : '205, 127, 50'}, 0.2)`
                        : 'none',
                      alignItems: 'center',
                      borderBottom: index === leaderboard.length - 1 ? 'none' : '1px solid #2a2a2a'
                    }}
                  >
                    {/* Rank */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {getRankIcon(entry.rank)}
                      <span style={{
                        fontWeight: '600',
                        color: entry.rank <= 3 ? getTrophyColor(entry.rank) : '#ffffff',
                        fontSize: '15px'
                      }}>
                        #{entry.rank}
                      </span>
                    </div>

                    {/* Wallet */}
                    <div style={{ fontFamily: 'monospace', color: '#ffffff', fontSize: '15px' }}>
                      {formatWallet(entry.wallet)}
                    </div>

                    {/* Net Profit */}
                    <div style={{
                      color: entry.score > 0 ? '#10b981' : '#ef4444',
                      fontWeight: '600',
                      fontSize: '15px'
                    }}>
                      {entry.score > 0 ? '+' : ''}{entry.score.toFixed(2)}
                    </div>

                    {/* Win Rate */}
                    <div style={{
                      color: entry.successRate >= 80 ? '#10b981' : entry.successRate >= 60 ? '#f59e0b' : '#ef4444',
                      fontWeight: '600',
                      fontSize: '15px'
                    }}>
                      {entry.successRate.toFixed(1)}%
                    </div>

                    {/* Total Bets */}
                    <div style={{ color: '#d1d5db', fontSize: '15px' }}>
                      {entry.totalTransactions}W / {Math.floor(entry.totalTransactions * (100 - entry.successRate) / 100)}L
                    </div>

                    {/* Wagered */}
                    <div style={{ color: '#d1d5db', fontFamily: 'monospace', fontSize: '15px' }}>
                      {formatVolume(entry.totalVolume)}
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => copyWallet(entry.wallet)}
                        style={{
                          background: 'none',
                          border: '1px solid #374151',
                          borderRadius: '6px',
                          padding: '6px',
                          cursor: 'pointer',
                          color: '#9ca3af',
                          transition: 'all 0.2s'
                        }}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#374151'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <Copy style={{ width: '14px', height: '14px' }} />
                      </button>
                      <button
                        onClick={() => openExplorer(entry.wallet)}
                        style={{
                          background: 'none',
                          border: '1px solid #374151',
                          borderRadius: '6px',
                          padding: '6px',
                          cursor: 'pointer',
                          color: '#9ca3af',
                          transition: 'all 0.2s'
                        }}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#374151'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <ExternalLink style={{ width: '14px', height: '14px' }} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{
          textAlign: 'center',
          marginTop: '40px',
          padding: '24px',
          color: '#6b7280',
          fontSize: '14px'
        }}>
          
        </div>
      </div>
    </div>
  );
}