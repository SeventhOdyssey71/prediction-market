"use client";

import React, { useState, useEffect } from 'react';
import { ArrowLeft, Edit3, Wallet, Circle, Trophy, TrendingUp, TrendingDown, Copy, Check } from 'lucide-react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useRouter } from 'next/navigation';
import { useSolanaHistory } from '@/hooks/useSolanaHistory';
import { useConnection } from '@solana/wallet-adapter-react';

export default function ProfilePage() {
  const router = useRouter();
  const { publicKey, connected } = useWallet();
  const { connection } = useConnection();
  const [balance, setBalance] = useState<number>(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  const { transactions, analytics, loading } = useSolanaHistory(
    publicKey?.toString() || null
  );

  // Get wallet balance
  useEffect(() => {
    const getBalance = async () => {
      if (publicKey && connected) {
        try {
          const bal = await connection.getBalance(publicKey);
          setBalance(bal / 1_000_000_000); // Convert to SOL
        } catch (error) {
          console.error('Error fetching balance:', error);
        }
      }
    };

    getBalance();
  }, [publicKey, connected, connection]);

  // Generate referral code from wallet address
  const getReferralCode = () => {
    if (!publicKey) return 'CONNECT';
    const address = publicKey.toString();
    return address.slice(-8).toUpperCase();
  };

  // Format wallet address
  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-6)}`;
  };

  // Get user avatar initial
  const getAvatarInitial = () => {
    if (!publicKey) return 'U';
    return publicKey.toString().charAt(0).toUpperCase();
  };

  // Copy functions
  const copyReferralCode = async () => {
    const code = getReferralCode();
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const copyWalletAddress = async () => {
    if (!publicKey) return;
    await navigator.clipboard.writeText(publicKey.toString());
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  // Calculate stats
  const totalBets = analytics?.totalTransactions || 0;
  const winRate = analytics?.successRate || 0;
  const wins = Math.floor(totalBets * (winRate / 100));
  const losses = totalBets - wins;
  const totalWagered = analytics?.totalVolume || 0;

  // Get recent bets (last 5)
  const recentBets = transactions.slice(0, 5);

  const formatAmount = (amount: number) => {
    if (amount === 0) return '0.00';
    if (amount < 0.01) return '<0.01';
    return amount.toFixed(2);
  };

  const getBetStatus = (tx: any) => {
    // This is a simplified status - in reality, you'd track bet outcomes
    if (tx.success) {
      return Math.random() > 0.3 ? 'Win' : 'Loss'; // Simulate some wins/losses
    }
    return 'Pending';
  };

  const getBetDirection = () => {
    return Math.random() > 0.5 ? 'Up' : 'Down';
  };

  if (!connected || !publicKey) {
    return (
      <div style={{
        minHeight: '100vh',
        backgroundColor: '#000000',
        padding: '20px',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{
          textAlign: 'center',
          padding: '60px',
          backgroundColor: '#1a1a1a',
          borderRadius: '16px',
          border: '1px solid #374151'
        }}>
          <Wallet style={{ width: '64px', height: '64px', margin: '0 auto 24px', color: '#374151' }} />
          <h3 style={{ fontSize: '24px', marginBottom: '16px', fontWeight: '600' }}>Connect Your Wallet</h3>
          <p style={{ fontSize: '16px', color: '#9ca3af', margin: 0 }}>Please connect your wallet to view your profile</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#000000',
      color: '#ffffff'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        padding: '20px',
        borderBottom: '1px solid #1a1a1a'
      }}>
        <button
          onClick={() => router.back()}
          style={{
            background: 'none',
            border: 'none',
            color: '#9ca3af',
            cursor: 'pointer',
            padding: '8px'
          }}
        >
          <ArrowLeft style={{ width: '20px', height: '20px' }} />
        </button>
        <h1 style={{
          fontSize: '20px',
          fontWeight: '600',
          margin: 0,
          letterSpacing: '-0.02em'
        }}>
          thirteen.
        </h1>
      </div>

      <div style={{
        maxWidth: '600px',
        margin: '0 auto',
        padding: '32px 20px'
      }}>
        {/* Profile Section */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          marginBottom: '40px'
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: '#10b981',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '24px',
            fontWeight: 'bold',
            color: '#ffffff'
          }}>
            {getAvatarInitial()}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '4px'
            }}>
              <h2 style={{
                fontSize: '20px',
                fontWeight: '600',
                margin: 0,
                color: '#ffffff'
              }}>
                {formatAddress(publicKey.toString())}
              </h2>
              <button
                onClick={copyWalletAddress}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  color: '#9ca3af'
                }}
              >
                {copiedAddress ? (
                  <Check style={{ width: '16px', height: '16px', color: '#10b981' }} />
                ) : (
                  <Edit3 style={{ width: '16px', height: '16px' }} />
                )}
              </button>
            </div>
            <div style={{
              fontSize: '14px',
              color: '#6b7280',
              fontFamily: 'monospace'
            }}>
              {formatAddress(publicKey.toString())}
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '16px',
          marginBottom: '40px'
        }}>
          {/* Balance */}
          <div style={{
            padding: '20px',
            backgroundColor: '#1a1a1a',
            borderRadius: '12px',
            border: '1px solid #374151',
            textAlign: 'center'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              marginBottom: '8px',
              color: '#9ca3af',
              fontSize: '12px',
              fontWeight: '500'
            }}>
              <Wallet style={{ width: '14px', height: '14px' }} />
              Balance
            </div>
            <div style={{
              fontSize: '18px',
              fontWeight: 'bold',
              color: '#10b981'
            }}>
              {formatAmount(balance)} SOL
            </div>
          </div>

          {/* Total Bets */}
          <div style={{
            padding: '20px',
            backgroundColor: '#1a1a1a',
            borderRadius: '12px',
            border: '1px solid #374151',
            textAlign: 'center'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              marginBottom: '8px',
              color: '#9ca3af',
              fontSize: '12px',
              fontWeight: '500'
            }}>
              <Circle style={{ width: '14px', height: '14px' }} />
              Total Bets
            </div>
            <div style={{
              fontSize: '18px',
              fontWeight: 'bold',
              color: '#ffffff'
            }}>
              {totalBets}
            </div>
          </div>

          {/* Wins/Losses */}
          <div style={{
            padding: '20px',
            backgroundColor: '#1a1a1a',
            borderRadius: '12px',
            border: '1px solid #374151',
            textAlign: 'center'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              marginBottom: '8px',
              color: '#9ca3af',
              fontSize: '12px',
              fontWeight: '500'
            }}>
              <Trophy style={{ width: '14px', height: '14px' }} />
              Wins / Losses
            </div>
            <div style={{
              fontSize: '18px',
              fontWeight: 'bold',
              color: '#ffffff'
            }}>
              <span style={{ color: '#10b981' }}>{wins}</span>
              <span style={{ color: '#9ca3af' }}> / </span>
              <span style={{ color: '#ef4444' }}>{losses}</span>
            </div>
          </div>

          {/* Win Rate */}
          <div style={{
            padding: '20px',
            backgroundColor: '#1a1a1a',
            borderRadius: '12px',
            border: '1px solid #374151',
            textAlign: 'center'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              marginBottom: '8px',
              color: '#9ca3af',
              fontSize: '12px',
              fontWeight: '500'
            }}>
              %
              Win Rate
            </div>
            <div style={{
              fontSize: '18px',
              fontWeight: 'bold',
              color: '#10b981'
            }}>
              {winRate.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Referral Program */}
        <div style={{
          padding: '24px',
          backgroundColor: '#1a1a1a',
          borderRadius: '12px',
          border: '1px solid #374151',
          marginBottom: '32px'
        }}>
          <h3 style={{
            fontSize: '16px',
            fontWeight: '600',
            marginBottom: '20px',
            color: '#ffffff'
          }}>
            🎁 Referral Program
          </h3>

          <div style={{ marginBottom: '16px' }}>
            <div style={{
              fontSize: '12px',
              color: '#9ca3af',
              marginBottom: '8px',
              fontWeight: '500'
            }}>
              Your Referral Code
            </div>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 16px',
              backgroundColor: '#111111',
              borderRadius: '8px',
              border: '1px solid #374151'
            }}>
              <div style={{
                fontSize: '16px',
                fontWeight: 'bold',
                fontFamily: 'monospace',
                color: '#ffffff',
                flex: 1
              }}>
                {getReferralCode()}
              </div>
              <button
                onClick={copyReferralCode}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  color: '#9ca3af'
                }}
              >
                {copiedCode ? (
                  <Check style={{ width: '16px', height: '16px', color: '#10b981' }} />
                ) : (
                  <Copy style={{ width: '16px', height: '16px' }} />
                )}
              </button>
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '16px',
            marginBottom: '16px'
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                fontSize: '20px',
                fontWeight: 'bold',
                color: '#10b981',
                marginBottom: '4px'
              }}>
                0.0000
              </div>
              <div style={{
                fontSize: '12px',
                color: '#9ca3af'
              }}>
                SOL Earned
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                fontSize: '20px',
                fontWeight: 'bold',
                color: '#ffffff',
                marginBottom: '4px'
              }}>
                0
              </div>
              <div style={{
                fontSize: '12px',
                color: '#9ca3af'
              }}>
                Referrals
              </div>
            </div>
          </div>

          <div style={{
            fontSize: '12px',
            color: '#6b7280',
            lineHeight: '1.5'
          }}>
            Share this code with friends. Earn up to 35% of fees from their bets.
          </div>
        </div>

        {/* Total Wagered */}
        <div style={{
          padding: '24px',
          backgroundColor: '#1a1a1a',
          borderRadius: '12px',
          border: '1px solid #374151',
          textAlign: 'center',
          marginBottom: '32px'
        }}>
          <div style={{
            fontSize: '12px',
            color: '#9ca3af',
            marginBottom: '8px',
            fontWeight: '500'
          }}>
            Total Wagered
          </div>
          <div style={{
            fontSize: '32px',
            fontWeight: 'bold',
            color: '#ffffff'
          }}>
            {formatAmount(totalWagered)} SOL
          </div>
        </div>

        {/* Recent Bets */}
        <div>
          <h3 style={{
            fontSize: '16px',
            fontWeight: '600',
            marginBottom: '16px',
            color: '#ffffff'
          }}>
            Recent Bets
          </h3>

          {loading ? (
            <div style={{
              padding: '40px',
              textAlign: 'center',
              color: '#9ca3af',
              backgroundColor: '#1a1a1a',
              borderRadius: '12px',
              border: '1px solid #374151'
            }}>
              Loading bets...
            </div>
          ) : recentBets.length === 0 ? (
            <div style={{
              padding: '40px',
              textAlign: 'center',
              color: '#9ca3af',
              backgroundColor: '#1a1a1a',
              borderRadius: '12px',
              border: '1px solid #374151'
            }}>
              No bets yet. Start trading to see your bet history!
            </div>
          ) : (
            <div style={{
              backgroundColor: '#1a1a1a',
              borderRadius: '12px',
              border: '1px solid #374151',
              overflow: 'hidden'
            }}>
              {recentBets.map((bet, index) => {
                const direction = getBetDirection();
                const status = getBetStatus(bet);
                return (
                  <div
                    key={bet.signature}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '16px 20px',
                      borderBottom: index === recentBets.length - 1 ? 'none' : '1px solid #2a2a2a'
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px'
                    }}>
                      {direction === 'Up' ? (
                        <TrendingUp style={{ width: '16px', height: '16px', color: '#10b981' }} />
                      ) : (
                        <TrendingDown style={{ width: '16px', height: '16px', color: '#ef4444' }} />
                      )}
                      <div>
                        <div style={{
                          fontSize: '14px',
                          fontWeight: '500',
                          color: '#ffffff',
                          marginBottom: '2px'
                        }}>
                          {formatAmount(bet.amount)} SOL {direction}
                        </div>
                      </div>
                    </div>
                    <div style={{
                      fontSize: '12px',
                      fontWeight: '500',
                      color: status === 'Win' ? '#10b981' :
                             status === 'Loss' ? '#ef4444' : '#f59e0b'
                    }}>
                      {status}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}