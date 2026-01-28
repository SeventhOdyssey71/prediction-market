"use client";

import React, { useState } from 'react';
import { X, ExternalLink, Clock, TrendingUp, TrendingDown, Activity, DollarSign } from 'lucide-react';
import { useSolanaHistory, TransactionData } from '@/hooks/useSolanaHistory';
import { useWallet } from '@solana/wallet-adapter-react';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HistoryModal({ isOpen, onClose }: HistoryModalProps) {
  const { publicKey } = useWallet();
  const [timeframe, setTimeframe] = useState<'1d' | '7d' | '30d' | 'all'>('7d');

  const { transactions, analytics, loading, error } = useSolanaHistory(
    publicKey?.toString() || null
  );

  // Filter transactions based on timeframe
  const getFilteredTransactions = () => {
    if (timeframe === 'all') return transactions;

    const now = Date.now();
    const timeframeDays = timeframe === '1d' ? 1 : timeframe === '7d' ? 7 : 30;
    const cutoff = now - (timeframeDays * 24 * 60 * 60 * 1000);

    return transactions.filter(tx => tx.timestamp > cutoff);
  };

  const filteredTransactions = getFilteredTransactions();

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

  const getTransactionIcon = (type: string, success: boolean) => {
    if (!success) return <X style={{ width: '14px', height: '14px', color: '#ef4444' }} />;

    switch (type) {
      case 'System Transfer':
      case 'Token Transfer':
        return <TrendingUp style={{ width: '14px', height: '14px', color: '#10b981' }} />;
      case 'Jupiter Swap':
      case 'Raydium Swap':
      case 'Orca Pool':
        return <Activity style={{ width: '14px', height: '14px', color: '#3b82f6' }} />;
      default:
        return <DollarSign style={{ width: '14px', height: '14px', color: '#9ca3af' }} />;
    }
  };

  const openExplorer = (signature: string) => {
    window.open(`https://explorer.solana.com/tx/${signature}`, '_blank');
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
          maxWidth: '900px',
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
            <Clock style={{ width: '24px', height: '24px', color: '#3b82f6' }} />
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', color: '#ffffff', margin: 0 }}>Transaction History</h2>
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

        {!publicKey ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#9ca3af' }}>
            <Activity style={{ width: '48px', height: '48px', margin: '0 auto 16px', color: '#374151' }} />
            <p>Connect your wallet to view transaction history</p>
          </div>
        ) : (
          <>
            {/* Analytics Summary */}
            {analytics && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '16px',
                marginBottom: '24px',
                padding: '16px',
                backgroundColor: '#1a1a1a',
                borderRadius: '8px',
                border: '1px solid #374151'
              }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#3b82f6' }}>
                    {analytics.totalTransactions}
                  </div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>Total TXs</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#10b981' }}>
                    {formatAmount(analytics.totalVolume)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>Volume (SOL)</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#f59e0b' }}>
                    {analytics.successRate.toFixed(1)}%
                  </div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>Success Rate</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#8b5cf6' }}>
                    {analytics.uniquePrograms}
                  </div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>Programs Used</div>
                </div>
              </div>
            )}

            {/* Timeframe Selector */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
              {(['1d', '7d', '30d', 'all'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid #374151',
                    backgroundColor: timeframe === tf ? '#3b82f6' : 'transparent',
                    color: timeframe === tf ? '#ffffff' : '#9ca3af',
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
                  Loading transaction history...
                </div>
              )}

              {error && (
                <div style={{ textAlign: 'center', padding: '40px', color: '#ef4444' }}>
                  {error}
                </div>
              )}

              {!loading && !error && filteredTransactions.length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: '#9ca3af' }}>
                  No transactions found for this timeframe
                </div>
              )}

              {!loading && !error && filteredTransactions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {/* Header Row */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '40px 1fr 100px 100px 120px 40px',
                      gap: '12px',
                      padding: '12px',
                      fontSize: '12px',
                      fontWeight: '500',
                      color: '#9ca3af',
                      borderBottom: '1px solid #374151'
                    }}
                  >
                    <div>Type</div>
                    <div>Transaction</div>
                    <div>Amount</div>
                    <div>Status</div>
                    <div>Time</div>
                    <div></div>
                  </div>

                  {/* Transaction Entries */}
                  {filteredTransactions.map((tx) => (
                    <div
                      key={tx.signature}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '40px 1fr 100px 100px 120px 40px',
                        gap: '12px',
                        padding: '12px',
                        fontSize: '13px',
                        backgroundColor: tx.success ? 'transparent' : 'rgba(239, 68, 68, 0.05)',
                        border: tx.success ? '1px solid transparent' : '1px solid rgba(239, 68, 68, 0.2)',
                        borderRadius: '6px',
                        alignItems: 'center'
                      }}
                    >
                      {/* Type Icon */}
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        {getTransactionIcon(tx.type, tx.success)}
                      </div>

                      {/* Transaction Details */}
                      <div>
                        <div style={{ fontWeight: '500', color: '#ffffff', marginBottom: '2px' }}>
                          {tx.type}
                        </div>
                        <div style={{ fontFamily: 'monospace', fontSize: '11px', color: '#9ca3af' }}>
                          {tx.signature.slice(0, 8)}...{tx.signature.slice(-8)}
                        </div>
                      </div>

                      {/* Amount */}
                      <div style={{
                        textAlign: 'right',
                        color: tx.amount > 0 ? '#ffffff' : '#9ca3af',
                        fontFamily: 'monospace'
                      }}>
                        {formatAmount(tx.amount)} SOL
                      </div>

                      {/* Status */}
                      <div style={{
                        textAlign: 'center',
                        color: tx.success ? '#10b981' : '#ef4444',
                        fontSize: '12px',
                        fontWeight: '500'
                      }}>
                        {tx.success ? 'Success' : 'Failed'}
                      </div>

                      {/* Time */}
                      <div style={{ color: '#9ca3af', fontSize: '11px' }}>
                        {formatTimestamp(tx.timestamp)}
                      </div>

                      {/* External Link */}
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        <button
                          onClick={() => openExplorer(tx.signature)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}
                        >
                          <ExternalLink style={{ width: '14px', height: '14px', color: '#9ca3af' }} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}