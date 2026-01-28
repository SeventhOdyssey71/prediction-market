"use client";

import { useState, useEffect } from 'react';
import { Connection, PublicKey, ParsedTransactionWithMeta } from '@solana/web3.js';
import { getCachedConnection } from '@/lib/cached-connection';

export interface TransactionData {
  signature: string;
  timestamp: number;
  type: string;
  amount: number;
  success: boolean;
  programId?: string;
  slot: number;
}

interface WalletAnalytics {
  totalTransactions: number;
  totalVolume: number;
  successRate: number;
  firstActivity: number;
  lastActivity: number;
  uniquePrograms: number;
  avgTransactionSize: number;
}

interface UseSolanaHistoryReturn {
  transactions: TransactionData[];
  analytics: WalletAnalytics | null;
  loading: boolean;
  error: string | null;
}

const RPC_ENDPOINT = 'https://solana.drpc.org';

export function useSolanaHistory(walletAddress: string | null): UseSolanaHistoryReturn {
  const [transactions, setTransactions] = useState<TransactionData[]>([]);
  const [analytics, setAnalytics] = useState<WalletAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!walletAddress) {
      setTransactions([]);
      setAnalytics(null);
      return;
    }

    const fetchWalletData = async () => {
      setLoading(true);
      setError(null);

      try {
        const connection = getCachedConnection();
        const publicKey = new PublicKey(walletAddress);

        // Get recent transaction signatures (limit to last 100 for performance)
        const signatures = await connection.getSignaturesForAddress(publicKey, { limit: 100 });

        const transactionData: TransactionData[] = [];

        // Process transactions in batches to avoid rate limits
        const batchSize = 10;
        for (let i = 0; i < signatures.length; i += batchSize) {
          const batch = signatures.slice(i, i + batchSize);

          try {
            const txDetails = await Promise.allSettled(
              batch.map(sig => connection.getParsedTransaction(sig.signature, { maxSupportedTransactionVersion: 0 }))
            );

            txDetails.forEach((result, index) => {
              if (result.status === 'fulfilled' && result.value) {
                const tx = result.value;
                const sig = batch[index];

                // Extract transaction info
                const txData: TransactionData = {
                  signature: sig.signature,
                  timestamp: (sig.blockTime || 0) * 1000,
                  type: getTransactionType(tx),
                  amount: getTransactionAmount(tx, walletAddress),
                  success: tx.meta?.err === null,
                  programId: tx.transaction.message.instructions[0]?.programId?.toString(),
                  slot: sig.slot
                };

                transactionData.push(txData);
              }
            });
          } catch (batchError) {
            console.warn('Error processing transaction batch:', batchError);
          }

          // Rate limiting delay
          if (i + batchSize < signatures.length) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        }

        // Sort by timestamp
        transactionData.sort((a, b) => b.timestamp - a.timestamp);

        // Calculate analytics
        const analytics = calculateAnalytics(transactionData);

        setTransactions(transactionData);
        setAnalytics(analytics);

      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch wallet data');
        console.error('Error fetching wallet history:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchWalletData();
  }, [walletAddress]);

  return { transactions, analytics, loading, error };
}

function getTransactionType(tx: ParsedTransactionWithMeta): string {
  const instructions = tx.transaction.message.instructions;

  if (instructions.length === 0) return 'Unknown';

  const firstInstruction = instructions[0];

  // Check for common program IDs
  if ('programId' in firstInstruction) {
    const programId = firstInstruction.programId.toString();

    switch (programId) {
      case '11111111111111111111111111111112': return 'System Transfer';
      case 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': return 'Token Transfer';
      case 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': return 'Token Account';
      case 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4': return 'Jupiter Swap';
      case '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM': return 'Raydium Swap';
      case 'CLMM9tUoggJu2wagPkkqs9eFG4BWhVBZWkP1qv3Sp7tR': return 'Orca Pool';
      default: return 'Program Interaction';
    }
  }

  return 'Unknown';
}

function getTransactionAmount(tx: ParsedTransactionWithMeta, walletAddress: string): number {
  if (!tx.meta?.preBalances || !tx.meta?.postBalances) return 0;

  const accountIndex = tx.transaction.message.accountKeys.findIndex(
    key => key.pubkey.toString() === walletAddress
  );

  if (accountIndex === -1) return 0;

  const preBalance = tx.meta.preBalances[accountIndex] || 0;
  const postBalance = tx.meta.postBalances[accountIndex] || 0;

  // Return the absolute difference in SOL (convert from lamports)
  return Math.abs((postBalance - preBalance) / 1e9);
}

function calculateAnalytics(transactions: TransactionData[]): WalletAnalytics {
  if (transactions.length === 0) {
    return {
      totalTransactions: 0,
      totalVolume: 0,
      successRate: 0,
      firstActivity: 0,
      lastActivity: 0,
      uniquePrograms: 0,
      avgTransactionSize: 0
    };
  }

  const successfulTxs = transactions.filter(tx => tx.success);
  const timestamps = transactions.map(tx => tx.timestamp).filter(t => t > 0);
  const amounts = transactions.map(tx => tx.amount).filter(a => a > 0);
  const programIds = Array.from(new Set(transactions.map(tx => tx.programId).filter(Boolean)));

  return {
    totalTransactions: transactions.length,
    totalVolume: amounts.reduce((sum, amount) => sum + amount, 0),
    successRate: transactions.length > 0 ? (successfulTxs.length / transactions.length) * 100 : 0,
    firstActivity: timestamps.length > 0 ? Math.min(...timestamps) : 0,
    lastActivity: timestamps.length > 0 ? Math.max(...timestamps) : 0,
    uniquePrograms: programIds.length,
    avgTransactionSize: amounts.length > 0 ? amounts.reduce((sum, amount) => sum + amount, 0) / amounts.length : 0
  };
}

// Hook for analyzing multiple wallets for leaderboard
export function useWalletLeaderboard(wallets: string[]) {
  const [leaderboard, setLeaderboard] = useState<Array<{
    wallet: string;
    analytics: WalletAnalytics;
    score: number;
  }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wallets.length === 0) {
      setLeaderboard([]);
      return;
    }

    const analyzeWallets = async () => {
      setLoading(true);
      setError(null);

      try {
        const connection = getCachedConnection();
        const results = [];

        for (const wallet of wallets) {
          try {
            const publicKey = new PublicKey(wallet);
            const signatures = await connection.getSignaturesForAddress(publicKey, { limit: 50 });

            const txData: TransactionData[] = [];

            // Process fewer transactions for leaderboard performance
            const limitedSigs = signatures.slice(0, 20);

            for (const sig of limitedSigs) {
              try {
                const tx = await connection.getParsedTransaction(sig.signature, { maxSupportedTransactionVersion: 0 });
                if (tx) {
                  txData.push({
                    signature: sig.signature,
                    timestamp: (sig.blockTime || 0) * 1000,
                    type: getTransactionType(tx),
                    amount: getTransactionAmount(tx, wallet),
                    success: tx.meta?.err === null,
                    programId: tx.transaction.message.instructions[0]?.programId?.toString(),
                    slot: sig.slot
                  });
                }
              } catch (txError) {
                // Skip failed transaction fetches
                continue;
              }
            }

            const analytics = calculateAnalytics(txData);

            // Calculate a composite score for ranking
            const score = (
              analytics.totalVolume * 0.4 +
              analytics.totalTransactions * 0.3 +
              (analytics.successRate / 100) * 0.3
            );

            results.push({ wallet, analytics, score });

            // Rate limiting
            await new Promise(resolve => setTimeout(resolve, 200));

          } catch (walletError) {
            console.warn(`Error analyzing wallet ${wallet}:`, walletError);
          }
        }

        // Sort by score descending
        results.sort((a, b) => b.score - a.score);
        setLeaderboard(results);

      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to analyze wallets');
        console.error('Error analyzing wallets:', err);
      } finally {
        setLoading(false);
      }
    };

    analyzeWallets();
  }, [wallets.join(',')]);

  return { leaderboard, loading, error };
}