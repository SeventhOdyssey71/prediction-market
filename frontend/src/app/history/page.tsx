"use client";

import React, { useState } from 'react';
import { ArrowLeft, Clock, TrendingUp, TrendingDown, Activity } from 'lucide-react';
import { useBetHistory, BetHistoryEntry } from '@/hooks/useBetHistory';
import { useWallet } from '@solana/wallet-adapter-react';
import { useRouter } from 'next/navigation';

export default function HistoryPage() {
  const router = useRouter();
  const { publicKey } = useWallet();
  const [timeframe, setTimeframe] = useState<'1d' | '7d' | '30d' | 'all'>('7d');

  const { betHistory, analytics, loading, error } = useBetHistory();

  // Filter bet history based on timeframe
  const getFilteredBets = () => {
    if (timeframe === 'all') return betHistory;

    const now = Date.now();
    const timeframeDays = timeframe === '1d' ? 1 : timeframe === '7d' ? 7 : 30;
    const cutoff = now - (timeframeDays * 24 * 60 * 60 * 1000);

    return betHistory.filter(bet => bet.timestamp > cutoff);
  };

  const filteredBets = getFilteredBets();

  const formatTimestamp = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatAmount = (amount: number) => {
    if (amount === 0) return '0.00';
    if (amount < 0.001) return '<0.001';
    return amount.toFixed(3);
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
          <Clock style={{ width: '28px', height: '28px', color: '#3b82f6' }} />
          <h1 style={{ fontSize: '28px', fontWeight: 'bold', margin: 0 }}>Bet History</h1>
        </div>
      </div>

      <div style={{
        maxWidth: '1200px',
        margin: '0 auto'
      }}>
        {!publicKey ? (
          <div style={{
            textAlign: 'center',
            padding: '80px 20px',
            color: '#9ca3af',
            backgroundColor: '#1a1a1a',
            borderRadius: '12px',
            border: '1px solid #374151'
          }}>
            <Activity style={{ width: '64px', height: '64px', margin: '0 auto 24px', color: '#374151' }} />
            <h3 style={{ fontSize: '20px', marginBottom: '8px', color: '#ffffff' }}>Connect Wallet</h3>
            <p style={{ fontSize: '16px', margin: 0 }}>Connect your wallet to view your bet history</p>
          </div>
        ) : (
          <>
            {/* Analytics Summary */}
            {analytics && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                gap: '20px',
                marginBottom: '32px'
              }}>
                <div style={{
                  padding: '24px',
                  backgroundColor: '#1a1a1a',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#ffffff', marginBottom: '8px' }}>
                    {analytics.totalBets}
                  </div>
                  <div style={{ fontSize: '14px', color: '#9ca3af' }}>Total Bets</div>
                </div>
                <div style={{
                  padding: '24px',
                  backgroundColor: '#1a1a1a',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#10b981', marginBottom: '8px' }}>
                    {analytics.winRate.toFixed(1)}%
                  </div>
                  <div style={{ fontSize: '14px', color: '#9ca3af' }}>Win Rate (0.25% Threshold)</div>
                </div>
                <div style={{
                  padding: '24px',
                  backgroundColor: '#1a1a1a',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#3b82f6', marginBottom: '8px' }}>
                    {formatAmount(analytics.totalWagered)}
                  </div>
                  <div style={{ fontSize: '14px', color: '#9ca3af' }}>Total Wagered (SOL)</div>
                </div>
                <div style={{
                  padding: '24px',
                  backgroundColor: '#1a1a1a',
                  borderRadius: '12px',
                  border: '1px solid #374151',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '32px', fontWeight: 'bold', color: analytics.netPnL >= 0 ? '#10b981' : '#ef4444', marginBottom: '8px' }}>
                    {analytics.netPnL >= 0 ? '+' : ''}{analytics.netPnL.toFixed(3)}
                  </div>
                  <div style={{ fontSize: '14px', color: '#9ca3af' }}>Net P&L (SOL)</div>
                </div>
              </div>
            )}

            {/* Timeframe Selector */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
              {(['1d', '7d', '30d', 'all'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  style={{
                    padding: '12px 20px',
                    borderRadius: '8px',
                    border: '1px solid #374151',
                    backgroundColor: timeframe === tf ? '#3b82f6' : 'transparent',
                    color: timeframe === tf ? '#ffffff' : '#9ca3af',
                    fontSize: '14px',
                    fontWeight: '500',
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
                  <div style={{ fontSize: '18px' }}>Loading bet history...</div>
                </div>
              )}

              {error && (
                <div style={{ textAlign: 'center', padding: '60px', color: '#ef4444' }}>
                  <div style={{ fontSize: '18px' }}>{error}</div>
                </div>
              )}

              {!loading && !error && filteredBets.length === 0 && (
                <div style={{ textAlign: 'center', padding: '60px', color: '#9ca3af' }}>
                  <Activity style={{ width: '48px', height: '48px', margin: '0 auto 16px', color: '#374151' }} />
                  <div style={{ fontSize: '18px', marginBottom: '8px' }}>No bets found</div>
                  <div>No transactions found for the selected timeframe</div>
                </div>
              )}

              {!loading && !error && filteredBets.length > 0 && (
                <>
                  {/* Header Row */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '60px 1fr 120px 120px 140px 60px',
                      gap: '16px',
                      padding: '20px 24px',
                      fontSize: '14px',
                      fontWeight: '600',
                      color: '#9ca3af',
                      borderBottom: '1px solid #374151',
                      backgroundColor: '#0f0f0f'
                    }}
                  >
                    <div>Side</div>
                    <div>Market</div>
                    <div>Amount</div>
                    <div>Price Change</div>
                    <div>Outcome</div>
                    <div>Time</div>
                  </div>

                  {/* Bet Entries */}
                  <div style={{ maxHeight: '600px', overflow: 'auto' }}>
                    {filteredBets.map((bet, index) => (
                      <div
                        key={bet.signature}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '60px 1fr 120px 120px 140px 60px',
                          gap: '16px',
                          padding: '20px 24px',
                          fontSize: '14px',
                          backgroundColor: bet.outcome === 'Win' ? 'rgba(16, 185, 129, 0.05)' :
                                         bet.outcome === 'Loss' ? 'rgba(239, 68, 68, 0.05)' :
                                         index % 2 === 0 ? 'transparent' : '#111111',
                          border: bet.outcome === 'Loss' ? '1px solid rgba(239, 68, 68, 0.2)' : 'none',
                          alignItems: 'center',
                          borderBottom: index === filteredBets.length - 1 ? 'none' : '1px solid #2a2a2a'
                        }}
                      >
                        {/* Bet Side Icon */}
                        <div style={{ display: 'flex', justifyContent: 'center' }}>
                          {bet.betSide === 'Up' ? (
                            <TrendingUp style={{ width: '14px', height: '14px', color: '#10b981' }} />
                          ) : (
                            <TrendingDown style={{ width: '14px', height: '14px', color: '#ef4444' }} />
                          )}
                        </div>

                        {/* Market Details */}
                        <div>
                          <div style={{ fontWeight: '600', color: '#ffffff', marginBottom: '4px', fontSize: '15px' }}>
                            {bet.marketSymbol} • {bet.betSide}
                          </div>
                          <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                            Start: ${bet.startPrice.toFixed(4)}
                            {bet.endPrice && ` → $${bet.endPrice.toFixed(4)}`}
                          </div>
                        </div>

                        {/* Bet Amount */}
                        <div style={{
                          textAlign: 'right',
                          color: '#ffffff',
                          fontFamily: 'monospace',
                          fontSize: '15px',
                          fontWeight: '600'
                        }}>
                          {formatAmount(bet.betAmount)} SOL
                        </div>

                        {/* Price Change */}
                        <div style={{
                          textAlign: 'right',
                          color: bet.priceChangePercent && bet.priceChangePercent !== 0 ?
                                (bet.priceChangePercent > 0 ? '#10b981' : '#ef4444') : '#9ca3af',
                          fontSize: '13px',
                          fontWeight: '600'
                        }}>
                          {bet.priceChangePercent !== null ? (
                            <>
                              {bet.priceChangePercent >= 0 ? '+' : ''}{bet.priceChangePercent.toFixed(3)}%
                              <div style={{
                                fontSize: '10px',
                                color: bet.thresholdMet ? '#10b981' : '#9ca3af',
                                marginTop: '2px'
                              }}>
                                {bet.thresholdMet ? '✓ 0.25%+' : '✗ <0.25%'}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: '#9ca3af' }}>Pending</span>
                          )}
                        </div>

                        {/* Outcome */}
                        <div style={{
                          textAlign: 'center',
                          color: bet.outcome === 'Win' ? '#10b981' :
                                 bet.outcome === 'Loss' ? '#ef4444' : '#9ca3af',
                          fontSize: '13px',
                          fontWeight: '600'
                        }}>
                          <div>{bet.outcome}</div>
                          {bet.outcome === 'Win' && bet.payout > 0 && (
                            <div style={{ fontSize: '10px', color: '#10b981', marginTop: '2px' }}>
                              +{formatAmount(bet.payout)} SOL
                            </div>
                          )}
                        </div>

                        {/* Time */}
                        <div style={{ color: '#9ca3af', fontSize: '13px' }}>
                          {formatTimestamp(bet.timestamp)}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}