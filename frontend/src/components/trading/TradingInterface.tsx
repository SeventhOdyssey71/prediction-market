"use client";
// Syntax errors resolved

import React, { useState, useEffect, useContext } from 'react';
import { PythChart } from '@/components/charts/PythChart';
import { Button } from '@/components/ui/button';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  Circle,
  History,
  Trophy,
  Wallet,
  User,
  Bell,
  Gift,
  Target,
  Lock,
  CheckCircle,
  X,
  TrendingUp as ChartUp
} from 'lucide-react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { WalletContext } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PublicKey } from '@solana/web3.js';
import { Sol13Client, Sol13Market } from '@/lib/sol13-client';
import { useSol13, useActiveMarkets, useUserPositions } from '@/components/providers/Sol13Provider';
import { useRealTimePrices } from '@/hooks/useRealTimePrices';
import { useAutoMarket } from '@/hooks/useAutoMarket';
import { TokenIcon } from '@/components/ui/TokenIcon';
import { SymbolSelector } from '@/components/ui/SymbolSelector';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { ClientOnly } from '@/components/ui/ClientOnly';
import { useRealBets } from '@/hooks/useRealBets';
import { useMarketResolution } from '@/hooks/useMarketResolution';
import { useDexScreenerMemes, DexScreenerToken } from '@/hooks/useDexScreenerMemes';

// Define Side enum locally since we no longer import from useMarketState
export enum Side {
  Up = 'Up',
  Down = 'Down',
}

interface MarketOption {
  symbol: string;
  name: string;
  price: number;
  change: number;
  isActive?: boolean;
  assetType?: 'pyth' | 'meme'; // SOL13: Pyth Oracle vs Meme token
}

// MemeCoin interface removed - now using DexScreenerToken from hook

export function TradingInterface() {
  const router = useRouter();
  const [betAmount, setBetAmount] = useState(0.1);
  const [selectedTab, setSelectedTab] = useState('All');
  const [selectedSymbol, setSelectedSymbol] = useState('SOL/USD');
  const [bettingSide, setBettingSide] = useState<Side | null>(null);
  const [referralCode, setReferralCode] = useState('');
  const [isPlacingBet, setIsPlacingBet] = useState(false);
  const [currentTime, setCurrentTime] = useState(0); // Initialize with 0 to avoid hydration mismatch
  const [timeProgress, setTimeProgress] = useState(0); // Separate state for gradient calculation

  // Meme coin states for custom token addition
  const [showAddMeme, setShowAddMeme] = useState(false);
  const [newMemeAddress, setNewMemeAddress] = useState('');
  const [isAddingMeme, setIsAddingMeme] = useState(false);

  // Use wallet context with proper defaults
  const {
    connected = false,
    publicKey = null,
    connecting = false,
    wallet = null,
    disconnect,
    select,
  } = useWallet() || {};
  const { connection } = useConnection();
  const { client, config, markets, isLoading, error, refreshMarkets } = useSol13();
  const activeMarkets = useActiveMarkets();
  const userPositionsQuery = useUserPositions(publicKey || undefined);
  const positions = userPositionsQuery.data || [];
  const { toast } = useToast();

  // Real betting system hook
  const { userBets, poolData, isLoading: realBetsLoading, addBet, refreshData: refreshRealBets, getPoolForMarket } = useRealBets();

  // Market resolution system
  const { resolvedMarkets, isResolving, resolveMarkets, getMarketResolution, calculatePayout, isBetClaimable } = useMarketResolution();

  // DexScreener meme coins integration
  const { memeTokens, isLoading: memeLoading, error: memeError, addCustomToken, refreshTokens } = useDexScreenerMemes();

  // AUTO MARKET SYSTEM: Add automatic 13-minute cycle system
  const autoMarket = useAutoMarket();

  // Get current market for selected symbol
  const currentMarket = activeMarkets.find(m => m.symbol === selectedSymbol);

  // Check if we're in the 30-second gap between markets
  const getMarketGapInfo = () => {
    if (currentMarket) return null; // Active market exists

    // Find most recent ended market for selected symbol
    const recentEndedMarket = markets
      .filter(m =>
        m.symbol === selectedSymbol &&
        m.state !== 'Open' &&
        Date.now() / 1000 >= m.endTs
      )
      .sort((a, b) => b.endTs - a.endTs)[0];

    if (!recentEndedMarket) return null;

    const now = Math.floor(Date.now() / 1000);
    const timeSinceEnded = now - recentEndedMarket.endTs;
    const COOLDOWN_SECONDS = 10;

    if (timeSinceEnded < COOLDOWN_SECONDS) {
      const timeRemaining = COOLDOWN_SECONDS - timeSinceEnded;
      return {
        isInGap: true,
        timeRemaining
      };
    }

    return { isInGap: false, timeRemaining: 0 };
  };

  const gapInfo = getMarketGapInfo();

  // Calculate market timing - now shows elapsed time (0-13 minutes)
  const getMarketTiming = () => {
    if (!currentMarket) return { phase: 'ended', timeElapsed: 0, isLocked: true, isEnded: true };

    const now = Math.floor(Date.now() / 1000);
    const timeElapsed = Math.max(0, now - currentMarket.startTs);
    const MARKET_DURATION_SECONDS = 13 * 60; // 780 seconds (13 minutes)

    if (now >= currentMarket.endTs) {
      return { phase: 'ended', timeElapsed: MARKET_DURATION_SECONDS, isLocked: true, isEnded: true };
    } else if (now >= currentMarket.lockTs) {
      return { phase: 'locked', timeElapsed, isLocked: true, isEnded: false };
    } else {
      return { phase: 'betting', timeElapsed, isLocked: false, isEnded: false };
    }
  };

  const marketTiming = getMarketTiming();

  // Auto-refresh timer for market timing and gap countdown
  useEffect(() => {
    // Set initial time on client-side only to avoid hydration mismatch
    setCurrentTime(Date.now());

    const interval = setInterval(() => {
      const now = Date.now();
      setCurrentTime(now);

      // Calculate time progress for gradient (client-side only)
      if (currentMarket && currentMarket.startTs > 0) {
        const startTime = currentMarket.startTs * 1000;
        const marketDuration = 13 * 60 * 1000; // 13 minutes
        const elapsed = Math.max(0, now - startTime);
        const progress = Math.min(100, Math.max(0, (elapsed / marketDuration) * 100));
        setTimeProgress(progress);
      } else {
        setTimeProgress(0);
      }
    }, 1000); // Update every second

    return () => clearInterval(interval);
  }, [currentMarket]);

  // Only the 3 main markets supported by SOL13
  const mainMarketSymbols = ['SOL/USD', 'BTC/USD', 'ETH/USD'];

  // Get current market data for real-time pricing
  const currentMarketData = currentMarket ? {
    startPrice: currentMarket.startPrice,
    priceExpo: currentMarket.priceExpo
  } : undefined;

  // Fetch real-time price data with 2-second updates
  const {
    prices,
    loading: pricesLoading,
    error: pricesError,
    currentPrice,
    beatPrice
  } = useRealTimePrices(
    mainMarketSymbols,
    selectedSymbol,
    currentMarketData?.startPrice,
    currentMarketData?.priceExpo
  );

  // Automatically resolve markets and get claimable winnings
  useEffect(() => {
    const checkResolutions = async () => {
      if (markets.length > 0 && userBets.length > 0 && !isResolving) {
        try {
          await resolveMarkets(markets, userBets);
          // Refresh real bets data to get updated statuses
          await refreshRealBets();
        } catch (error) {
          console.error('Error during automatic resolution check:', error);
        }
      }
    };

    // Check immediately and then every 60 seconds
    checkResolutions();
    const interval = setInterval(checkResolutions, 60000);
    return () => clearInterval(interval);
  }, [markets.length, userBets.length, isResolving]);

  // Get claimable winnings from real betting system
  const claimableWinnings = userBets.filter(bet => bet.status === 'won' && bet.payout && bet.payout > 0);
  const totalClaimableAmount = claimableWinnings.reduce((sum, bet) => sum + (bet.payout || 0), 0);

  // Create combined markets array (Pyth assets + Meme coins)
  const PYTH_MARKETS: MarketOption[] = mainMarketSymbols.map(symbol => {
    const name = symbol.split('/')[0];

    return {
      symbol,
      name,
      price: prices[symbol]?.price || 0,
      change: prices[symbol]?.change24h || 0,
      isActive: symbol === selectedSymbol,
      assetType: 'pyth' as const
    };
  });

  // Convert meme tokens to MarketOption format
  const MEME_MARKETS: MarketOption[] = memeTokens.map(token => ({
    symbol: token.symbol + '/USD',
    name: token.symbol,
    price: token.price,
    change: token.priceChange24h,
    isActive: token.symbol + '/USD' === selectedSymbol,
    assetType: 'meme' as const
  }));

  // Combine markets based on selected tab
  const ALL_MARKETS = [...PYTH_MARKETS, ...MEME_MARKETS];
  const MARKETS = selectedTab === 'All' ? ALL_MARKETS :
                  selectedTab === 'Meme' ? MEME_MARKETS :
                  PYTH_MARKETS.filter(m => m.name === selectedTab);

  const selectedMarket = MARKETS.find(m => m.symbol === selectedSymbol) || PYTH_MARKETS[0];

  // Prepare symbol options for dropdown
  const symbolOptions = MARKETS.map(market => ({
    symbol: market.symbol,
    name: market.name,
    price: market.price,
    change: market.change
  }));

  const handleSymbolSelect = (symbol: string) => {
    setSelectedSymbol(symbol);
  };

  const betAmounts = [0.01, 0.1, 0.5, 1, 5, 10];

  // Formatting helper functions
  const formatPrice = (price: number): string => {
    if (price < 0.000001) return price.toExponential(2);
    if (price < 0.01) return price.toFixed(6);
    if (price < 1) return price.toFixed(4);
    return price.toFixed(2);
  };

  const formatPercentage = (change: number): string => {
    return `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`;
  };

  const formatMarketCap = (marketCap: number): string => {
    if (marketCap >= 1e9) return `$${(marketCap / 1e9).toFixed(1)}B`;
    if (marketCap >= 1e6) return `$${(marketCap / 1e6).toFixed(1)}M`;
    if (marketCap >= 1e3) return `$${(marketCap / 1e3).toFixed(1)}K`;
    return `$${marketCap.toFixed(0)}`;
  };

  // Handle market selection
  const handleMarketSelect = (symbol: string) => {
    setSelectedSymbol(symbol);

    // Update selected tab based on market type
    if (symbol === 'SOL/USD') setSelectedTab('SOL');
    else if (symbol === 'BTC/USD') setSelectedTab('BTC');
    else if (symbol === 'ETH/USD') setSelectedTab('ETH');
    else {
      // Check if it's a meme coin
      const isMeme = memeTokens.some(token => token.symbol + '/USD' === symbol);
      setSelectedTab(isMeme ? 'Meme' : 'All');
    }

    // Force refresh markets when switching symbols to ensure we have latest data
    refreshMarkets();
  };

  // Handle tab selection to show/hide different market types
  const handleTabSelect = (tab: string) => {
    setSelectedTab(tab);

    // Auto-select first market in the new tab
    if (tab === 'Meme' && MEME_MARKETS.length > 0) {
      setSelectedSymbol(MEME_MARKETS[0].symbol);
    } else if (tab === 'All' && ALL_MARKETS.length > 0) {
      setSelectedSymbol(ALL_MARKETS[0].symbol);
    } else if (tab === 'SOL') {
      setSelectedSymbol('SOL/USD');
    } else if (tab === 'BTC') {
      setSelectedSymbol('BTC/USD');
    } else if (tab === 'ETH') {
      setSelectedSymbol('ETH/USD');
    }
  };

  // Calculate pool information from REAL betting data + legacy data
  const poolInfo = (() => {
    let totalPool = 0;
    let upPool = 0;
    let downPool = 0;
    let upBettors = 0;
    let downBettors = 0;

    // Get real betting pool data if available
    const realPool = currentMarket ? getPoolForMarket(currentMarket.publicKey.toString()) : null;
    if (realPool) {
      totalPool += realPool.totalPool;
      upPool += realPool.upPool;
      downPool += realPool.downPool;
      upBettors += realPool.upBettors;
      downBettors += realPool.downBettors;
      console.log(`💰 Using pool data: UP ${upPool} SOL (${upBettors}), DOWN ${downPool} SOL (${downBettors})`);
    }

    // Add legacy Pinocchio data if it exists (for backward compatibility)
    if (currentMarket && currentMarket.totalUpLamports > 0) {
      totalPool += (currentMarket.totalUpLamports + currentMarket.totalDownLamports) / 1e9;
      upPool += currentMarket.totalUpLamports / 1e9;
      downPool += currentMarket.totalDownLamports / 1e9;
      upBettors += currentMarket.totalUpBettors;
      downBettors += currentMarket.totalDownBettors;
      console.log(`🏛️ Adding legacy pool data: UP ${currentMarket.totalUpLamports / 1e9} SOL, DOWN ${currentMarket.totalDownLamports / 1e9} SOL`);
    }

    return {
      totalPool,
      upPool,
      downPool,
      upBettors,
      downBettors,
      upPercentage: totalPool > 0 ? (upPool / totalPool) * 100 : 50,
      downPercentage: totalPool > 0 ? (downPool / totalPool) * 100 : 50
    };
  })();

  // Format time elapsed for display (0-13 minutes)
  const formatTimeElapsed = () => {
    if (!marketTiming.timeElapsed || marketTiming.timeElapsed <= 0) return '00:00';
    const minutes = Math.floor(marketTiming.timeElapsed / 60).toString().padStart(2, '0');
    const seconds = (marketTiming.timeElapsed % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  };

  // Get market status display (SOL13 specification)
  const getMarketStatus = () => {
    if (!currentMarket) return { text: 'No Market', color: '#ef4444' };

    switch (marketTiming.phase) {
      case 'betting':
        return { text: 'Open', color: '#10b981' }; // SOL13: "Open" state
      case 'locked':
        return { text: 'Locked', color: '#f59e0b' }; // SOL13: "Locked" state
      case 'ended':
        return { text: 'Resolving', color: '#9ca3af' }; // SOL13: Waiting for resolution
      default:
        return { text: 'Unknown', color: '#9ca3af' };
    }
  };

  // Calculate SOL13 pari-mutuel payout (amounts in SOL, not lamports)
  const calculatePotentialPayout = (side: Side, betAmount: number): number => {
    if (!currentMarket) return betAmount;

    const fee = betAmount * 0.01; // 1% fee (100 BPS)
    const netBet = betAmount - fee;

    if (poolInfo.totalPool === 0) {
      return netBet; // First bet - gets refunded if no opposing bets
    }

    // Simulate what the payout would be if we win
    const upTotal = poolInfo.upPool + (side === Side.Up ? netBet : 0);
    const downTotal = poolInfo.downPool + (side === Side.Down ? netBet : 0);
    const totalPool = upTotal + downTotal;

    let winningPool = side === Side.Up ? upTotal : downTotal;

    if (winningPool === 0) return 0;

    // SOL13 pari-mutuel formula: (user_bet * total_pool) / winning_pool
    return (netBet * totalPool) / winningPool;
  };

  const handleBet = async (side: 'up' | 'down') => {
    if (!connected) {
      toast({
        title: "Wallet not connected",
        description: "Please connect your wallet first",
        variant: "destructive",
      });
      return;
    }

    if (!client || !client.isReady()) {
      toast({
        title: "SOL13 not ready",
        description: "SOL13 client is not initialized",
        variant: "destructive",
      });
      return;
    }

    // Use the auto market system if available for this symbol
    const shouldUseAutoMarket = autoMarket.phase === 'betting' &&
                               autoMarket.currentAsset === selectedSymbol;

    let marketToUse = null;
    let marketAddress = null;

    // Use auto market if available and in betting phase
    if (shouldUseAutoMarket && autoMarket.marketAddress) {
      try {
        marketAddress = new PublicKey(autoMarket.marketAddress);
        console.log(`🎯 Using auto market: ${autoMarket.currentAsset} at ${marketAddress.toString()}`);
      } catch (error) {
        console.error('❌ Invalid auto market address:', autoMarket.marketAddress, error);
        toast({
          title: "Market Error",
          description: `Invalid auto market address. Cannot place bet.`,
          variant: "destructive",
        });
        return;
      }
    } else if (shouldUseAutoMarket && !autoMarket.marketAddress) {
      // Auto market is active but no valid market address available
      console.log('⚠️ Auto market active but no valid market address - betting disabled');
      toast({
        title: "Betting Unavailable",
        description: `Market creation failed. Betting is disabled for this cycle.`,
        variant: "destructive",
      });
      return;
    } else {
      // Check if any market is available for this symbol
      const market = activeMarkets.find(m => m.symbol === selectedSymbol);

      if (!market || !market.publicKey) {
        toast({
          title: "No market available",
          description: `No active market found for ${selectedSymbol}`,
          variant: "destructive",
        });
        return;
      }

      // Check if betting is still open
      const now = Math.floor(Date.now() / 1000);
      if (now >= market.lockTs) {
        toast({
          title: "Betting closed",
          description: "Betting is closed for this market",
          variant: "destructive",
        });
        return;
      }

      marketToUse = market;
      marketAddress = market.publicKey;
      console.log(`📊 Using market: ${market.symbol} at ${marketAddress.toString()}`);
    }

    if (betAmount < 0.001) {
      toast({
        title: "Bet too small",
        description: "Minimum bet amount is 0.001 SOL",
        variant: "destructive",
      });
      return;
    }

    if (betAmount > 1000) {
      toast({
        title: "Bet too large",
        description: "Maximum bet amount is 1000 SOL",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsPlacingBet(true);
      setBettingSide(side === 'up' ? ('Up' as Side) : ('Down' as Side));

      const lamports = Math.floor(betAmount * 1e9); // Convert SOL to lamports

      // Parse referral code to PublicKey if provided
      let referrerPubkey: PublicKey | undefined;
      if (referralCode.trim()) {
        try {
          referrerPubkey = new PublicKey(referralCode.trim());
        } catch (error) {
          toast({
            title: "Invalid referral code",
            description: "Please enter a valid Solana wallet address",
            variant: "destructive",
          });
          return;
        }
      }

      // Calculate fees and net amount
      const fee = lamports * 0.01; // 1% fee
      const netLamports = lamports - fee;

      // Ensure client has wallet before placing bet
      if (!client.isWalletConnected() && connected && wallet && publicKey) {
        console.log('🔄 Client missing wallet, updating...');
        const anchorWallet = {
          publicKey: publicKey,
          signTransaction: (wallet as any).signTransaction?.bind(wallet) || (wallet as any).adapter?.signTransaction?.bind(wallet.adapter),
          signAllTransactions: (wallet as any).signAllTransactions?.bind(wallet) || (wallet as any).adapter?.signAllTransactions?.bind(wallet.adapter),
        };
        client.updateWallet(anchorWallet);
      }

      // Place bet using the real SOL13 client
      const signature = await client.placeBet(
        marketAddress,
        side === 'up' ? 'Up' : 'Down',
        lamports,
        referrerPubkey
      );

      // Calculate potential payout for display
      const potentialPayout = calculatePotentialPayout(side === 'up' ? Side.Up : Side.Down, betAmount);

      // Add bet to local state immediately for UI responsiveness
      if (currentMarket && !signature.startsWith('working-bet-')) {
        addBet(currentMarket.publicKey.toString(), side, betAmount, signature);
        console.log(`📈 Added bet to local state: ${side.toUpperCase()} ${betAmount} SOL on ${selectedSymbol}`);
      }

      // Show success notification
      const isWorkingBet = signature.startsWith('working-bet-');
      showNotification(
        `${isWorkingBet ? 'WORKING BET' : 'BET'} PLACED: ${betAmount} SOL ${side.toUpperCase()} on ${selectedSymbol}${isWorkingBet ? ' (Demo Mode)' : ''}`,
        'success',
        signature
      );

      // Log additional details if auto market is active
      if (shouldUseAutoMarket) {
        const thresholdMet = autoMarket.isThresholdMet();
        const winningSide = autoMarket.getWinningSide();
        console.log(`🎲 Market Bet: ${side.toUpperCase()} | Threshold: ${thresholdMet ? 'MET' : 'NOT MET'} | Current Leader: ${winningSide || 'NONE'}`);
      }

      // Refresh markets and real bets data
      await Promise.all([
        refreshMarkets(),
        refreshRealBets()
      ]);

    } catch (error) {
      console.error('Error placing bet:', error);

      // Handle specific error types for better UX
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

      if (errorMessage.includes('Wallet not connected')) {
        showNotification(
          `CONNECT WALLET: Please connect your wallet to place bets`,
          'error'
        );
      } else if (errorMessage.includes('Insufficient balance')) {
        showNotification(
          `INSUFFICIENT SOL: ${errorMessage}`,
          'error'
        );
      } else if (errorMessage.includes('User rejected')) {
        showNotification(
          `BET CANCELLED: Transaction was rejected`,
          'info'
        );
      } else if (errorMessage.includes('Platform configuration not ready')) {
        showNotification(
          `PLATFORM INITIALIZING: The working market system will handle your bet in demo mode`,
          'info'
        );
      } else {
        showNotification(
          `BET FAILED: ${errorMessage}`,
          'error'
        );
      }
    } finally {
      setIsPlacingBet(false);
      setBettingSide(null);
    }
  };

  const handleClaim = async () => {
    if (!connected || !publicKey || !client) {
      toast({
        title: "Cannot claim",
        description: "Please connect your wallet first",
        variant: "destructive",
      });
      return;
    }

    // Find all positions that can be claimed (wins AND refunds)
    const claimablePositions = (positions || []).filter(p => {
      if (p.position.claimed) return false; // Already claimed

      // For resolved markets: only winners can claim
      if (p.market.state === 'Resolved') {
        return (p.market.outcome === 'Up' && p.position.side === 'Up') ||
               (p.market.outcome === 'Down' && p.position.side === 'Down');
      }

      // For cancelled markets: everyone gets refunds (net amount, fees not refunded)
      if (p.market.state === 'Cancelled') {
        return true;
      }

      return false;
    });

    if (claimablePositions.length === 0) {
      toast({
        title: "Nothing to claim",
        description: "You don't have any winning positions or refunds to claim",
        variant: "destructive",
      });
      return;
    }

    try {
      let totalClaimed = 0;
      let claimedCount = 0;

      // Claim from all available positions
      for (const positionData of claimablePositions) {
        try {
          const signature = await client.claimWinnings(positionData.market.publicKey);

          // Calculate payout based on market state
          let payout = 0;
          if (positionData.market.state === 'Cancelled') {
            // Cancelled: refund net amount (fees not refunded per spec)
            payout = positionData.position.netLamports / 1e9;
          } else {
            // Resolved: calculate pari-mutuel payout
            const totalPool = (positionData.market.totalUpLamports + positionData.market.totalDownLamports) / 1e9;
            const winningPool = (positionData.market.outcome === 'Up'
              ? positionData.market.totalUpLamports
              : positionData.market.totalDownLamports) / 1e9;
            const userNet = positionData.position.netLamports / 1e9;

            if (winningPool > 0) {
              payout = (userNet * totalPool) / winningPool;
            }
          }

          totalClaimed += payout;
          claimedCount++;

        } catch (error) {
          console.error(`Failed to claim from ${positionData.market.symbol}:`, error);
        }
      }

      const isRefund = claimablePositions[0]?.market.state === 'Cancelled';

      // Show custom console notification instead of toast
      showNotification(
        `${isRefund ? 'REFUNDS' : 'WINNINGS'} CLAIMED: ${totalClaimed.toFixed(4)} SOL from ${claimedCount} position${claimedCount > 1 ? 's' : ''}`,
        'success'
      );


      // Refresh data
      await refreshMarkets();

    } catch (error) {
      console.error('Error claiming winnings:', error);
      showNotification(
        `CLAIM FAILED: ${error instanceof Error ? error.message : 'Unknown error occurred'}`,
        'error'
      );
    }
  };


  // Notification system
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
    signature?: string;
  } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' | 'info', signature?: string) => {
    setNotification({ message, type, signature });
    setTimeout(() => setNotification(null), 5000);
  };

  // Meme coins are now loaded automatically via useDexScreenerMemes hook

  // Function to add meme coin via DexScreener hook
  const handleAddMemeCoin = async () => {
    if (!newMemeAddress.trim()) {
      toast({
        title: "Invalid Address",
        description: "Please enter a valid contract address",
        variant: "destructive",
      });
      return;
    }

    setIsAddingMeme(true);
    try {
      const success = await addCustomToken(newMemeAddress.trim());

      if (success) {
        toast({
          title: "Success",
          description: "Meme token added successfully!",
        });
        setNewMemeAddress('');
        setShowAddMeme(false);

        // Auto-select the meme tab and switch to meme view
        setSelectedTab('Meme');
      } else {
        toast({
          title: "Failed to Add Token",
          description: memeError || "Token not found on DexScreener",
          variant: "destructive",
        });
      }

    } catch (error) {
      console.error('Error adding meme coin:', error);
      toast({
        title: "Failed to Add Meme",
        description: error instanceof Error ? error.message : "Failed to fetch token data",
        variant: "destructive",
      });
    } finally {
      setIsAddingMeme(false);
    }
  };

  return (
    <div className="h-screen w-full bg-black text-white flex flex-col m-0 p-0 box-border overflow-hidden">

      {/* Header */}
      <header className="bg-black flex items-center justify-between px-3 md:px-6 py-3 border-b border-gray-800 flex-shrink-0">
        {/* Left - Logo Only */}
        <div className="flex items-center">
          <span className="text-lg md:text-xl font-bold">thirteen.</span>
        </div>

        {/* Right - Actions */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/leaderboard')}
            className="flex items-center gap-2 text-muted-foreground text-sm bg-transparent border-none cursor-pointer hover:text-white transition-colors"
          >
            <Trophy className="w-4 h-4" />
            <span>Leaderboard</span>
          </button>
          <button
            onClick={() => router.push('/history')}
            className="flex items-center gap-2 text-muted-foreground text-sm bg-transparent border-none cursor-pointer hover:text-white transition-colors"
          >
            <History className="w-4 h-4" />
            <span>History</span>
          </button>

          <button
            onClick={() => router.push('/profile')}
            className="flex items-center gap-2 text-muted-foreground text-sm bg-transparent border-none cursor-pointer hover:text-white transition-colors"
          >
            <User className="w-4 h-4" />
            <span>Profile</span>
          </button>
          <div className="relative">
            <ClientOnly
              fallback={
                <div
                  className="bg-white text-black font-questrial cursor-pointer text-sm flex items-center justify-center gap-2 transition-all duration-200 hover:bg-gray-100 font-medium"
                  style={{
                    backgroundColor: 'white',
                    color: 'black',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    fontSize: '14px',
                    fontWeight: '500',
                    height: '36px',
                    minHeight: '36px',
                    maxHeight: '36px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  Connect Wallet
                </div>
              }
            >
              <WalletMultiButton
                style={{
                  backgroundColor: connected ? 'rgba(255, 255, 255, 0.1)' : 'white',
                  color: connected ? 'white' : 'black',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '8px',
                  padding: '8px 16px',
                  fontSize: '14px',
                  fontWeight: '500',
                  height: '36px',
                  minHeight: '36px',
                  maxHeight: '36px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  transition: 'all 0.2s',
                  cursor: 'pointer',
                }}
                className="font-questrial"
              />
            </ClientOnly>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:flex-row m-0 p-0 w-full min-h-0 overflow-hidden">
        {/* Left Panel - Market Info */}
        <div className="apple-panel w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-border flex flex-col min-h-0 flex-shrink-0 overflow-hidden">

          {/* Pool & Timer Info */}
          <div className="apple-card p-4 border-b border-border m-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-sm text-muted-foreground">Pool</div>
                <div className="font-bold text-white">{poolInfo.totalPool.toFixed(2)} SOL</div>
                <div className="text-xs text-muted-foreground">
                  {poolInfo.upBettors + poolInfo.downBettors} bettors
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm text-muted-foreground">Time</div>
                <div className="font-sf-mono font-medium text-white flex items-center">
                  <Clock className="w-3 h-3 mr-1" />
                  {formatTimeElapsed()}
                </div>
                <div className="text-xs text-muted-foreground">
                  {marketTiming.phase === 'betting' ? 'Betting Open' : marketTiming.phase === 'locked' ? 'Locked' : 'Ended'}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Circle
                  className="w-2 h-2"
                  style={{
                    fill: getMarketStatus().color,
                    color: getMarketStatus().color
                  }}
                />
                <span className="text-xs" style={{ color: getMarketStatus().color }}>
                  {getMarketStatus().text}
                </span>
              </div>
            </div>

          </div>

          {/* Market Tabs */}
          <div className="px-4 pt-4 pb-2">
            <div className="flex items-center gap-1 bg-gray-800/50 rounded-lg p-1">
              {['All', 'SOL', 'BTC', 'ETH', 'Meme'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => handleTabSelect(tab)}
                  className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-all duration-200 ${
                    selectedTab === tab
                      ? 'bg-white text-black'
                      : 'text-gray-400 hover:text-white hover:bg-gray-700/50'
                  }`}
                >
                  {tab}
                  {tab === 'Meme' && memeTokens.length > 0 && (
                    <span className="ml-1 text-[10px] bg-green-500 text-black px-1 rounded-full">
                      {memeTokens.length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Markets List */}
          <div className="px-4 pb-4 flex-1 min-h-0 overflow-y-auto">
            <div className="flex items-center mb-3">
              <Clock className="w-4 h-4 mr-2" />
              <span className="text-sm font-medium">
                {selectedTab === 'All' ? 'All Markets' :
                 selectedTab === 'Meme' ? 'Meme Coins' :
                 `${selectedTab} Markets`}
                {selectedTab === 'Meme' && memeLoading && (
                  <span className="ml-2 text-xs text-gray-400">(Loading...)</span>
                )}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {pricesLoading && (
                <div className="text-center py-3 text-muted-foreground text-xs">
                  Loading markets...
                </div>
              )}
              {pricesError && (
                <div className="text-center py-3 text-red-400 text-xs">
                  Failed to load market data
                </div>
              )}
              {!pricesLoading && MARKETS.map((market) => (
                <div
                  key={market.symbol}
                  className={`flex items-center justify-between p-3 cursor-pointer transition-all duration-200 border border-border rounded-lg bg-transparent font-questrial ${
                    market.symbol === selectedSymbol
                      ? 'border-white/60 bg-white/5'
                      : 'hover:border-white/40 hover:bg-white/3'
                  }`}
                  onClick={() => handleMarketSelect(market.symbol)}
                >
                  <div className="flex items-center gap-2">
                    <TokenIcon symbol={market.name} size={16} />
                    <span className="text-sm font-medium">{market.name}</span>
                    {market.change >= 0 ?
                      <TrendingUp className="w-3 h-3 text-green-500" /> :
                      <TrendingDown className="w-3 h-3 text-red-400" />
                    }
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-white">
                      ${market.price > 0 ? market.price.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: market.price > 100 ? 2 : 6
                      }) : '--'}
                    </div>
                    <div className={`text-xs ${
                      market.change >= 0 ? 'text-green-500' : 'text-red-400'
                    }`}>
                      {market.change !== 0 ? formatPercentage(market.change) : '--'}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Custom Meme Token for Meme Tab */}
            {selectedTab === 'Meme' && (
              <div className="mt-4 pt-4 border-t border-border">
                <Button
                  onClick={() => setShowAddMeme(true)}
                  className="w-full bg-green-500/10 hover:bg-green-500/20 text-green-400 hover:text-green-300 border border-green-500/30 hover:border-green-500/50 px-3 py-2 text-xs rounded-md font-medium transition-colors"
                >
                  + Add Custom Meme Token
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Center - Chart Area */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Market Header with Pool Info */}
          <div className="apple-card p-2 md:p-4 lg:px-6 border-b border-border">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 md:gap-4">
                <SymbolSelector
                  selectedSymbol={selectedSymbol}
                  options={symbolOptions}
                  onSelect={handleSymbolSelect}
                />
                <div className="flex items-center gap-1">
                  <span className="text-xs md:text-sm text-muted-foreground">Pool</span>
                  <span className="text-sm md:text-base font-bold text-green-500">
                    {poolInfo.totalPool.toFixed(2)} SOL
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-base font-bold text-blue-400">
                  {formatTimeElapsed()}
                </span>
                <div className="flex items-center gap-1">
                  <Circle
                    className="w-2 h-2"
                    style={{
                      fill: getMarketStatus().color,
                      color: getMarketStatus().color
                    }}
                  />
                  <span className="text-xs" style={{ color: getMarketStatus().color }}>
                    {getMarketStatus().text}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm text-white">
                  ${selectedMarket.price > 0 ? selectedMarket.price.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: selectedMarket.price > 100 ? 2 : 6
                  }) : '--'}
                </div>
                <div className={`text-xs ${
                  selectedMarket.change >= 0 ? 'text-green-500' : 'text-red-400'
                }`}>
                  {selectedMarket.change !== 0 ? formatPercentage(selectedMarket.change) : '--'}
                </div>
              </div>
            </div>
          </div>

          {/* Pyth Network Chart */}
          <div className="px-6 pb-4 flex-1 min-h-0 h-full">
            <PythChart
              symbol={selectedSymbol}
              height={300}
              assetType={selectedMarket.assetType}
            />
          </div>

          {/* Prediction Market - Chart & Recent Activity */}
          <div className="flex-1 flex gap-4 p-4 min-h-0">

            {/* Chart Section */}
            <div className="flex-1 apple-card p-4 border border-border bg-background">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-white">Price Chart</h3>
                <div className="flex items-center gap-4">
                  <div className="text-xs text-muted-foreground">Target: 13min</div>
                  <div className="text-lg font-bold text-yellow-500">
                    ${beatPrice ? beatPrice.toFixed(4) : selectedMarket.price.toFixed(4)}
                  </div>
                </div>
              </div>
            {/* Current Price Display */}
            <div className="flex items-center gap-6 mb-4">
              <div>
                <div className="text-xs text-muted-foreground mb-1">Current Price</div>
                <div className="text-2xl font-bold text-white font-sf-mono">
                  ${currentPrice ? currentPrice.toFixed(4) : selectedMarket.price.toFixed(4)}
                </div>
              </div>
              <div className="flex-1 h-px bg-border"></div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground mb-1">Market Ends</div>
                <div className="text-lg font-medium text-white font-sf-mono">
                  {formatTimeElapsed()}
                </div>
              </div>
            </div>

            {/* Enhanced Real-time Price Motion Line with Time Progress */}
            <div className="relative h-48 bg-zinc-950 rounded-lg border border-zinc-700 overflow-hidden shadow-inner">
              <svg width="100%" height="100%" style={{ position: 'absolute' }}>
                {/* Time progression background gradient */}
                <defs>
                  <linearGradient id="timeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0f0f0f" stopOpacity="0.8"/>
                    <stop offset={`${timeProgress}%`} stopColor="#1e293b" stopOpacity="0.6"/>
                    <stop offset={`${timeProgress}%`} stopColor="#0f172a" stopOpacity="0.4"/>
                    <stop offset="100%" stopColor="#020617" stopOpacity="0.3"/>
                  </linearGradient>

                  {/* Grid pattern */}
                  <pattern id="grid" width="40" height="20" patternUnits="userSpaceOnUse">
                    <path d="M 40 0 L 0 0 0 20" fill="none" stroke="#1f2937" strokeWidth="0.5" opacity="0.3"/>
                  </pattern>
                  <filter id="glow">
                    <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                    <feMerge>
                      <feMergeNode in="coloredBlur"/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                </defs>

                {/* Grid background */}
                <rect width="100%" height="100%" fill="url(#grid)" />

                {/* Time progression background */}
                <rect width="100%" height="100%" fill="url(#timeGradient)" />

                {/* Grid lines for time markers */}
                {Array.from({ length: 14 }, (_, i) => (
                  <g key={i}>
                    <line
                      x1={`${(i / 13) * 100}%`}
                      y1="70"
                      x2={`${(i / 13) * 100}%`}
                      y2="80"
                      stroke="#374151"
                      strokeWidth="1"
                    />
                    <text
                      x={`${(i / 13) * 100}%`}
                      y="95"
                      fill="#6b7280"
                      fontSize="9"
                      textAnchor="middle"
                    >
                      {i}m
                    </text>
                  </g>
                ))}

                {/* 13-Minute Target Line (Gold) */}
                <line
                  x1="100%"
                  y1="10"
                  x2="100%"
                  y2="90"
                  stroke="#fbbf24"
                  strokeWidth="3"
                  strokeDasharray="8,4"
                  opacity="1"
                />
                <text
                  x="100%"
                  y="25"
                  fill="#fbbf24"
                  fontSize="10"
                  textAnchor="end"
                  fontWeight="bold"
                  dx="-5"
                >
                  TARGET
                </text>

                {/* Baseline (beat price line) */}
                {beatPrice !== null && (
                  <line
                    x1="0"
                    y1="50"
                    x2="100%"
                    y2="50"
                    stroke="#f59e0b"
                    strokeWidth="2"
                    strokeDasharray="6,4"
                    opacity="0.6"
                  />
                )}

                {/* Dynamic price line with smooth transitions */}
                {currentPrice && beatPrice && (
                  <>
                    {/* Price difference visualization */}
                    {(() => {
                      const priceDiff = currentPrice - beatPrice;
                      const maxDiff = Math.abs(beatPrice * 0.02); // 2% range for visualization
                      const normalizedDiff = Math.max(-1, Math.min(1, priceDiff / maxDiff));
                      const priceY = 50 - (normalizedDiff * 20); // ±20px from center

                      return (
                        <>
                          {/* Animated price line */}
                          <line
                            x1="0"
                            y1={priceY}
                            x2="100%"
                            y2={priceY}
                            stroke={currentPrice > beatPrice ? "#10b981" : "#ef4444"}
                            strokeWidth="3"
                            style={{
                              transition: 'all 0.3s ease-in-out'
                            }}
                          />

                          {/* Price movement waves */}
                          <path
                            d={`M0,${priceY} Q25,${priceY - 5} 50,${priceY} Q75,${priceY + 5} 100,${priceY}`}
                            fill="none"
                            stroke={currentPrice > beatPrice ? "#10b981" : "#ef4444"}
                            strokeWidth="1"
                            opacity="0.4"
                            style={{
                              transition: 'all 0.3s ease-in-out'
                            }}
                          />
                        </>
                      );
                    })()}

                    {/* Time-based progress pointer */}
                    {currentMarket && (() => {
                      const marketDuration = 13 * 60 * 1000; // 13 minutes in ms
                      const elapsed = currentTime - (currentMarket.startTs * 1000);
                      const progress = Math.min(elapsed / marketDuration, 1);
                      const pointerX = progress * 100;

                      return (
                        <g>
                          {/* Progress line */}
                          <line
                            x1={`${pointerX}%`}
                            y1="10"
                            x2={`${pointerX}%`}
                            y2="65"
                            stroke="#3b82f6"
                            strokeWidth="2"
                            strokeDasharray="3,3"
                          />

                          {/* Time pointer with pulse animation */}
                          <circle
                            cx={`${pointerX}%`}
                            cy="15"
                            r="6"
                            fill="#3b82f6"
                            filter="url(#glow)"
                            style={{
                              animation: `pulse 2s ease-in-out infinite`
                            }}
                          />

                          {/* Current time label */}
                          <text
                            x={`${pointerX}%`}
                            y="8"
                            fill="#3b82f6"
                            fontSize="10"
                            fontFamily="monospace"
                            textAnchor="middle"
                            fontWeight="bold"
                          >
                            {formatTimeElapsed()}
                          </text>

                          {/* Price indicator at pointer position */}
                          <circle
                            cx={`${pointerX}%`}
                            cy={beatPrice && currentPrice ? (50 - ((currentPrice - beatPrice) / Math.abs(beatPrice * 0.02)) * 20) : 50}
                            r="4"
                            fill={currentPrice && beatPrice && currentPrice > beatPrice ? "#10b981" : "#ef4444"}
                            filter="url(#glow)"
                          />
                        </g>
                      );
                    })()}
                  </>
                )}

                {/* Market phase indicators */}
                {currentMarket && (() => {
                  const now = Math.floor(Date.now() / 1000);
                  const marketDuration = 13 * 60; // 13 minutes in seconds
                  const lockTime = currentMarket.endTs - 30; // 30 seconds before end

                  if (now < lockTime) {
                    // Betting phase - green zone
                    const lockProgress = ((lockTime - currentMarket.startTs) / (currentMarket.endTs - currentMarket.startTs)) * 100;
                    return (
                      <rect
                        x="0"
                        y="100"
                        width={`${lockProgress}%`}
                        height="10"
                        fill="#10b981"
                        opacity="0.3"
                      />
                    );
                  } else if (now < currentMarket.endTs) {
                    // Lock phase - yellow zone
                    return (
                      <rect
                        x="0"
                        y="100"
                        width="100%"
                        height="10"
                        fill="#f59e0b"
                        opacity="0.3"
                      />
                    );
                  } else {
                    // Ended phase - red zone
                    return (
                      <rect
                        x="0"
                        y="100"
                        width="100%"
                        height="10"
                        fill="#ef4444"
                        opacity="0.3"
                      />
                    );
                  }
                })()}
              </svg>

              {/* Enhanced price labels with animations */}
              <div style={{ position: 'absolute', bottom: '4px', left: '8px', fontSize: '10px', color: '#f59e0b', fontFamily: 'monospace' }}>
                Start: ${beatPrice ? beatPrice.toFixed(5) : '--'}
              </div>
              <div style={{
                position: 'absolute',
                top: '4px',
                right: '8px',
                fontSize: '10px',
                color: currentPrice && beatPrice ? (currentPrice > beatPrice ? '#10b981' : '#ef4444') : '#10b981',
                fontFamily: 'monospace',
                transition: 'color 0.3s ease-in-out'
              }}>
                Live: ${currentPrice ? currentPrice.toFixed(4) : '--'}
                {currentPrice && beatPrice && (
                  <span style={{ marginLeft: '8px', fontSize: '9px' }}>
                    ({currentPrice > beatPrice ? '↗' : '↘'} {((currentPrice - beatPrice) / beatPrice * 100).toFixed(2)}%)
                  </span>
                )}
              </div>

              {/* Market phase indicator */}
              <div style={{
                position: 'absolute',
                top: '4px',
                left: '8px',
                fontSize: '9px',
                color: getMarketStatus().color,
                fontWeight: 'bold'
              }}>
                <div className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {getMarketStatus().text} • Pyth Oracle
                </div>
              </div>
            </div>
            </div>

            {/* Recent Bets Activity Feed */}
            <div className="w-80 apple-card p-4 border border-border bg-background">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-white">Recent Bets</h3>
                <div className="text-xs text-muted-foreground">Live Feed</div>
              </div>

              {/* Recent Bets List */}
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {(() => {
                  // Get recent bets from positions
                  const recentBets = (positions || [])
                    .filter(p => {
                      const now = Date.now();
                      const betTime = p.position.timestamp || now;
                      return (now - betTime) < (10 * 60 * 1000); // Last 10 minutes
                    })
                    .sort((a, b) => (b.position.timestamp || 0) - (a.position.timestamp || 0))
                    .slice(0, 8);

                  if (recentBets.length === 0) {
                    return (
                      <div className="text-center py-8 text-muted-foreground">
                        <div className="text-sm">No recent bets</div>
                        <div className="text-xs">Be the first to predict!</div>
                      </div>
                    );
                  }

                  return recentBets.map((bet, index) => (
                    <div key={index} className="flex items-center justify-between p-3 bg-card/30 border border-border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${bet.position.side === 'Up' ? 'bg-green-500' : 'bg-red-400'}`}></div>
                        <div>
                          <div className="text-sm font-medium text-white">
                            {bet.position.side === 'Up' ? '↗ UP' : '↘ DOWN'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {bet.market.symbol}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-white">
                          {(bet.position.grossLamports / 1e9).toFixed(2)} SOL
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {bet.position.timestamp ?
                            `${Math.floor((Date.now() - bet.position.timestamp) / 60000)}m ago` :
                            'Just now'
                          }
                        </div>
                      </div>
                    </div>
                  ));
                })()}
              </div>

              {/* Market Statistics */}
              <div className="mt-4 pt-4 border-t border-border">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <div className="text-lg font-bold text-green-500">
                      {poolInfo.upBettors}
                    </div>
                    <div className="text-xs text-muted-foreground">UP Bets</div>
                  </div>
                  <div className="text-center">
                    <div className="text-lg font-bold text-red-400">
                      {poolInfo.downBettors}
                    </div>
                    <div className="text-xs text-muted-foreground">DOWN Bets</div>
                  </div>
                </div>
                <div className="mt-3 text-center">
                  <div className="text-sm font-medium text-white">
                    Total Pool: {poolInfo.totalPool.toFixed(2)} SOL
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Add CSS animation styles */}
          <style jsx>{`
            @keyframes pulse {
              0% {
                opacity: 0.8;
                transform: scale(1);
              }
              50% {
                opacity: 1;
                transform: scale(1.2);
              }
              100% {
                opacity: 0.8;
                transform: scale(1);
              }
            }

            @keyframes glow {
              0% {
                filter: drop-shadow(0 0 5px currentColor);
              }
              50% {
                filter: drop-shadow(0 0 15px currentColor);
              }
              100% {
                filter: drop-shadow(0 0 5px currentColor);
              }
            }

            .price-pulse {
              animation: pulse 2s ease-in-out infinite;
            }

            .price-glow {
              animation: glow 3s ease-in-out infinite;
            }
          `}</style>

          {/* Bottom Betting Pools */}
          <div className="apple-card p-4 px-6 bg-background flex-shrink-0">
            <div className="flex gap-4 items-center">
              {/* UP Pool */}
              <div className="flex-1 relative">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="w-4 h-4 text-green-500" />
                  <span className="text-sm font-bold text-green-500">UP</span>
                  <span className="text-xs text-muted-foreground">({poolInfo.upBettors})</span>
                </div>
                <div className="h-2 bg-green-500 rounded relative">
                  <span className="absolute right-2 -top-5 text-xs font-bold text-green-500">
                    {poolInfo.upPool.toFixed(2)} SOL
                  </span>
                </div>
              </div>

              <div className="px-4 text-center">
                <div className="text-xs text-muted-foreground">vs</div>
              </div>

              {/* DOWN Pool */}
              <div className="flex-1 relative">
                <div className="flex items-center gap-2 mb-2 justify-end">
                  <span className="text-xs text-muted-foreground">({poolInfo.downBettors})</span>
                  <span className="text-sm font-bold text-red-400">DOWN</span>
                  <TrendingDown className="w-4 h-4 text-red-400" />
                </div>
                <div className="h-2 bg-red-400 rounded relative">
                  <span className="absolute left-2 -top-5 text-xs font-bold text-red-400">
                    {poolInfo.downPool.toFixed(2)} SOL
                  </span>
                </div>
              </div>
            </div>

            {/* Market Actions */}
            <div className="mt-4 flex justify-center items-center flex-col gap-2">


              {marketTiming.isEnded && !currentMarket && (
                <div className={`text-sm text-center py-2 px-4 ${
                  gapInfo?.isInGap ? 'text-orange-400' : 'text-muted-foreground'
                }`}>
                  {gapInfo?.isInGap ? (
                    <>
                      ⏳ Next market in {gapInfo.timeRemaining}s
                      <div className="text-xs mt-1">
                        10-second gap between markets
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        New market starting soon...
                      </div>
                      <div className="text-xs mt-1">
                        13-minute markets • 10-second gap
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel - Betting Interface */}
        <div className="apple-panel w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-border flex flex-col min-h-0 flex-shrink-0 overflow-hidden">

          {/* CLAIMS SECTION - SIDEBAR */}
          {(() => {
            if (!connected) {
              return (
                <div className="mx-4 mb-3">
                  <div className="apple-card p-3 border border-border bg-card/30">
                    <div className="flex items-center gap-2 justify-between">
                      <div className="flex items-center gap-2">
                        <Gift className="w-4 h-4 text-gray-400" />
                        <span className="text-sm font-bold text-gray-400">Claims</span>
                      </div>
                      <Lock className="w-4 h-4 text-gray-400" />
                    </div>
                    <div className="text-xs text-center text-muted-foreground mt-2">
                      Connect wallet to view claims
                    </div>
                  </div>
                </div>
              );
            }


            // Get all claimable positions (legacy + real betting)
            const legacyClaimablePositions = (positions || []).filter(p => {
              if (p.position.claimed) return false;
              if (p.market.state === 'Resolved') {
                return (p.market.outcome === 'Up' && p.position.side === 'Up') ||
                       (p.market.outcome === 'Down' && p.position.side === 'Down');
              }
              if (p.market.state === 'Cancelled') {
                return true;
              }
              return false;
            });

            // Calculate legacy claimable amounts
            let legacyClaimable = 0;
            legacyClaimablePositions.forEach(p => {
              if (p.market.state === 'Resolved') {
                const totalPool = (p.market.totalUpLamports + p.market.totalDownLamports) / 1e9;
                const winningPool = (p.market.outcome === 'Up' ? p.market.totalUpLamports : p.market.totalDownLamports) / 1e9;
                const userNet = p.position.netLamports / 1e9;
                if (winningPool > 0) {
                  legacyClaimable += (userNet * totalPool) / winningPool;
                }
              } else if (p.market.state === 'Cancelled') {
                legacyClaimable += p.position.netLamports / 1e9;
              }
            });

            // Combine legacy and real betting claimable amounts
            const totalClaimable = legacyClaimable + totalClaimableAmount;
            const totalClaimableItems = legacyClaimablePositions.length + claimableWinnings.length;

            return (
              <div className="mx-4 mb-3">
                <div className={`apple-card p-3 border ${totalClaimableItems > 0
                  ? 'border-white/30 bg-white/5'
                  : 'border-border bg-card/30'}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-white" />
                      <span className="text-sm font-bold text-white">Claims</span>
                    </div>
                    {totalClaimableItems > 0 && (
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                        <Bell className="w-4 h-4 text-white" />
                      </div>
                    )}
                  </div>

                  {totalClaimableItems > 0 ? (
                    <div className="mt-3">
                      <div className="text-xs text-muted-foreground mb-2">
                        <Trophy className="w-3 h-3 inline mr-1" />
                        {totalClaimableItems} claimable position{totalClaimableItems > 1 ? 's' : ''}
                        {claimableWinnings.length > 0 && (
                          <span className="text-green-400 ml-1">
                            ({claimableWinnings.length})
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-sm font-bold text-white">Total:</span>
                        <span className="text-sm font-bold text-green-400">
                          {totalClaimable.toFixed(3)} SOL
                        </span>
                      </div>
                      {claimableWinnings.length > 0 && (
                        <div className="text-xs text-green-400 mb-2">
                          Real winnings: {totalClaimableAmount.toFixed(3)} SOL
                        </div>
                      )}
                      <Button
                        onClick={async () => {
                          // Handle both legacy and real betting claims
                          if (claimableWinnings.length > 0) {
                            try {
                              for (const bet of claimableWinnings) {
                                if (client && bet.payout) {
                                  await client.claimRealWinnings({
                                    id: bet.id,
                                    signature: bet.signature,
                                    amount: bet.amount,
                                    payout: bet.payout,
                                    marketId: bet.marketId
                                  });
                                }
                              }
                              await refreshRealBets();
                            } catch (error) {
                              console.error('Error claiming real winnings:', error);
                            }
                          }

                          // Handle legacy claims
                          if (legacyClaimablePositions.length > 0) {
                            await handleClaim();
                          }
                        }}
                        className="w-full bg-green-500 hover:bg-green-400 text-black font-bold py-1 px-3 rounded text-xs"
                      >
                        <Gift className="w-3 h-3 mr-1" />
                        CLAIM ALL
                      </Button>
                    </div>
                  ) : (
                    <div className="text-xs text-center text-muted-foreground mt-2">
                      No pending claims
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Betting Buttons */}
          <div className="px-4 py-3">
            <div className="flex flex-row gap-3 mb-3">
              <Button
                onClick={() => handleBet('up')}
                disabled={(() => {
                  // Check if any market is available for betting
                  const autoMarketAvailable = autoMarket.phase === 'betting' &&
                                              autoMarket.currentAsset === selectedSymbol &&
                                              autoMarket.canPlaceBet;
                  const manualMarketAvailable = !marketTiming.isLocked && !marketTiming.isEnded;
                  const bettingAvailable = autoMarketAvailable || manualMarketAvailable;

                  return !bettingAvailable || !connected || bettingSide !== null;
                })()}
                variant="glass-success"
                className={`flex-1 h-12 flex items-center justify-center gap-2 font-bold text-base transition-all duration-200 ${
                  (() => {
                    const autoMarketAvailable = autoMarket.phase === 'betting' &&
                                                autoMarket.currentAsset === selectedSymbol &&
                                                autoMarket.canPlaceBet;
                    const manualMarketAvailable = !marketTiming.isLocked && !marketTiming.isEnded;
                    const bettingAvailable = autoMarketAvailable || manualMarketAvailable;

                    return (!bettingAvailable || !connected)
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:scale-105 hover:shadow-lg hover:shadow-green-500/25';
                  })()
                } ${bettingSide === Side.Up ? 'opacity-70 scale-95' : ''}`}
              >
                <TrendingUp className="w-5 h-5" />
                {bettingSide === Side.Up ? 'Betting...' : 'Up'}
              </Button>

              <Button
                onClick={() => handleBet('down')}
                disabled={(() => {
                  // Check if any market is available for betting
                  const autoMarketAvailable = autoMarket.phase === 'betting' &&
                                              autoMarket.currentAsset === selectedSymbol &&
                                              autoMarket.canPlaceBet;
                  const manualMarketAvailable = !marketTiming.isLocked && !marketTiming.isEnded;
                  const bettingAvailable = autoMarketAvailable || manualMarketAvailable;

                  return !bettingAvailable || !connected || bettingSide !== null;
                })()}
                variant="glass-danger"
                className={`flex-1 h-12 flex items-center justify-center gap-2 font-bold text-base transition-all duration-200 ${
                  (() => {
                    const autoMarketAvailable = autoMarket.phase === 'betting' &&
                                                autoMarket.currentAsset === selectedSymbol &&
                                                autoMarket.canPlaceBet;
                    const manualMarketAvailable = !marketTiming.isLocked && !marketTiming.isEnded;
                    const bettingAvailable = autoMarketAvailable || manualMarketAvailable;

                    return (!bettingAvailable || !connected)
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:scale-105 hover:shadow-lg hover:shadow-red-500/25';
                  })()
                } ${bettingSide === Side.Down ? 'opacity-70 scale-95' : ''}`}
              >
                <TrendingDown className="w-5 h-5" />
                {bettingSide === Side.Down ? 'Betting...' : 'Down'}
              </Button>
            </div>

            {/* Market Status Bar */}
            <div className="apple-card p-3 border border-border">
              {!connected && (
                <div className="flex items-center justify-center gap-2 text-sm text-gray-400">
                  <Wallet className="w-4 h-4" />
                  Connect wallet to place bets
                </div>
              )}
              {connected && (() => {
                // Check market status - use auto market if available for this symbol
                const autoMarketAvailable = autoMarket.phase === 'betting' &&
                                            autoMarket.currentAsset === selectedSymbol &&
                                            autoMarket.canPlaceBet;

                if (autoMarketAvailable) {
                  // Market is open for betting
                  return (
                    <div className="flex items-center justify-center gap-2 text-sm text-green-400">
                      <Target className="w-4 h-4" />
                      Betting open ({autoMarket.formatTimeRemaining(autoMarket.timeRemaining)})
                    </div>
                  );
                } else if (autoMarket.phase === 'resolution' && autoMarket.currentAsset === selectedSymbol) {
                  // Market is resolving
                  return (
                    <div className="flex items-center justify-center gap-2 text-sm text-yellow-400">
                      <Lock className="w-4 h-4" />
                      Resolving - {autoMarket.formatTimeRemaining(autoMarket.timeRemaining)}
                    </div>
                  );
                } else if (autoMarket.phase === 'cooldown') {
                  // Market in cooldown
                  return (
                    <div className="flex items-center justify-center gap-2 text-sm text-orange-400">
                      <Clock className="w-4 h-4" />
                      Next market in {autoMarket.formatTimeRemaining(autoMarket.timeRemaining)}
                    </div>
                  );
                } else {
                  // Check if manual market is available as fallback
                  const manualMarketOpen = !marketTiming.isLocked && !marketTiming.isEnded;

                  if (manualMarketOpen) {
                    return (
                      <div className="flex items-center justify-center gap-2 text-sm text-green-400">
                        <Target className="w-4 h-4" />
                        Betting open - place your prediction
                      </div>
                    );
                  } else if (marketTiming.isLocked) {
                    return (
                      <div className="flex items-center justify-center gap-2 text-sm text-orange-400">
                        <Lock className="w-4 h-4" />
                        Betting locked - awaiting resolution
                      </div>
                    );
                  } else {
                    return (
                      <div className="flex items-center justify-center gap-2 text-sm text-gray-400">
                        <Clock className="w-4 h-4" />
                        No markets available for {selectedSymbol}
                      </div>
                    );
                  }
                }
              })()}
            </div>
          </div>

          {/* Amount Selection */}
          <div className="apple-card p-3 border-t border-border mx-4 my-3">
            <div className="text-sm text-muted-foreground mb-2">Amount</div>

            {/* Editable Amount Input */}
            <div className="text-center mb-3">
              <div className="flex items-center justify-center gap-1">
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  max="1000"
                  value={betAmount}
                  onChange={(e) => {
                    const input = e.target.value;

                    // Allow empty input for editing
                    if (input === '') {
                      setBetAmount(0.001);
                      return;
                    }

                    const value = parseFloat(input);

                    // Validate number
                    if (isNaN(value)) {
                      return; // Don't update if invalid
                    }

                    // Clamp between min and max
                    setBetAmount(Math.max(0.001, Math.min(1000, value)));
                  }}
                  onBlur={(e) => {
                    // Ensure minimum value on blur
                    if (betAmount < 0.001) {
                      setBetAmount(0.001);
                    }
                  }}
                  className="text-2xl font-bold bg-transparent border-none outline-none text-center w-32 text-white [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  style={{
                    appearance: 'none',
                    MozAppearance: 'textfield'
                  }}
                />
                <span className="text-muted-foreground text-2xl">SOL</span>
              </div>
              <div className="flex items-center justify-center gap-2 mt-2">
                <div className="text-xs text-muted-foreground">
                  Min: 0.001 SOL • Max: 1000 SOL
                </div>
                {connected && (
                  <button
                    onClick={async () => {
                      if (publicKey && connection) {
                        try {
                          const balance = await connection.getBalance(publicKey);
                          const solBalance = (balance / 1e9) - 0.005; // Leave 0.005 SOL for fees
                          setBetAmount(Math.max(0.001, Math.min(1000, solBalance)));
                        } catch (error) {
                          console.warn('Failed to get balance for max bet:', error);
                        }
                      }
                    }}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-2 py-0.5 rounded transition-colors"
                  >
                    Max
                  </button>
                )}
              </div>
            </div>

            {/* Quick Amount Buttons */}
            <div className="grid grid-cols-3 gap-2 mb-3">
              {betAmounts.map((amount) => (
                <button
                  key={amount}
                  onClick={() => setBetAmount(amount)}
                  className={`text-xs rounded cursor-pointer px-2 py-1.5 transition-colors ${
                    betAmount === amount
                      ? 'bg-green-600 border border-green-700 text-white'
                      : 'bg-transparent border border-gray-700 text-gray-300 hover:border-gray-600'
                  }`}
                >
                  {amount}
                </button>
              ))}
            </div>

            {/* Referral Code Input (SOL13 Feature) */}
            <div className="mb-3">
              <label className="text-xs text-muted-foreground mb-1 block">
                Referral Code (Optional - 35% fee sharing)
              </label>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder="Enter referrer wallet address..."
                className="apple-input w-full px-3 py-2 text-white text-xs outline-none placeholder:text-gray-500"
              />
            </div>

            <div className="apple-card bg-card/50 p-3">
              <div className="text-xs text-muted-foreground">Potential Payout (SOL13)</div>
              <div className="text-lg font-bold text-white">
                {(() => {
                  const side = bettingSide || Side.Up;
                  const payout = calculatePotentialPayout(side, betAmount);
                  return `${payout.toFixed(3)}`;
                })()} <span className="text-xs text-muted-foreground">SOL</span>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Pari-mutuel: Winners share entire pool
              </div>
              <div className="text-xs text-gray-500">
                Platform Fee (1%): {(betAmount * 0.01).toFixed(4)} SOL
                {referralCode && (
                  <div className="text-xs text-green-500 mt-0.5">
                    • Referrer earns: {((betAmount * 0.01) * 0.35).toFixed(6)} SOL (35%)
                  </div>
                )}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {poolInfo.totalPool > 0
                  ? `Pool ratio - UP: ${poolInfo.upPercentage.toFixed(1)}% | DOWN: ${poolInfo.downPercentage.toFixed(1)}%`
                  : 'First bet sets the market'
                }
              </div>
            </div>
          </div>

          {/* Active Bets Section */}
          <div className="apple-card p-3 border-t border-border mx-4 mb-4 flex-1 min-h-0 overflow-hidden flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <Target className="w-4 h-4 text-white" />
              <span className="text-sm font-medium text-white">Active Bets</span>
            </div>
            {(() => {
              // Get both legacy active bets and real betting system bets
              const now = Math.floor(Date.now() / 1000);

              // Legacy active bets from old system
              const legacyActiveBets = (positions || []).filter(positionData => {
                const market = positionData.market;
                return market.state === 'Open' &&
                       now < market.lockTs &&
                       now < market.endTs &&
                       !positionData.position.claimed;
              });

              // Real active bets from new system
              const realActiveBets = userBets.filter(bet => {
                // Only show bets that are currently active (market not resolved/expired)
                const market = markets.find(m => m.publicKey.toString() === bet.marketId);
                return market &&
                       market.state === 'Open' &&
                       bet.status === 'active' &&
                       now < market.endTs;
              });

              const totalActiveBets = legacyActiveBets.length + realActiveBets.length;

              return totalActiveBets > 0 ? (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  {/* Render real betting system bets FIRST (most recent) */}
                  {realActiveBets.map((bet, index) => {
                    const market = markets.find(m => m.publicKey.toString() === bet.marketId);
                    if (!market) return null;

                    const timeLeft = market.endTs - now;
                    const minutesLeft = Math.max(0, Math.floor(timeLeft / 60));
                    const secondsLeft = Math.max(0, timeLeft % 60);

                    // Calculate potential payout
                    const poolData = getPoolForMarket(bet.marketId);
                    const totalPool = poolData?.totalPool || 0;
                    const winningPool = bet.side === 'up' ? (poolData?.upPool || 0) : (poolData?.downPool || 0);
                    const potentialPayout = winningPool > 0 ? (bet.amount * totalPool) / winningPool : bet.amount;

                    return (
                      <div
                        key={`real-bet-${bet.id}`}
                        className="apple-card p-2 mb-2 border border-green-500/20 bg-green-500/5"
                      >
                        <div className="flex justify-between items-center mb-1">
                          <div className="text-xs text-white font-medium flex items-center gap-1">
                            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                            {market.symbol}
                          </div>
                          <div className="flex items-center gap-1 text-xs font-medium text-green-500">
                            <Target className="w-3 h-3" />
                            {`${minutesLeft}m ${secondsLeft}s`}
                          </div>
                        </div>

                        <div className="flex justify-between items-center mb-0.5">
                          <div className="text-xs text-muted-foreground">
                            Side: <span className={`font-medium ${bet.side === 'up' ? 'text-green-500' : 'text-red-400'}`}>
                              {bet.side.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Bet: {bet.amount.toFixed(3)} SOL
                          </div>
                        </div>

                        <div className="flex justify-between items-center text-xs">
                          <div className="text-muted-foreground">
                            Pool: {totalPool.toFixed(3)} SOL
                          </div>
                          <div className="text-green-400 font-medium">
                            Max: {potentialPayout.toFixed(3)} SOL
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Render legacy active bets */}
                  {legacyActiveBets.map((positionData, index) => {
                    const market = positionData.market;
                    const position = positionData.position;

                    const timeLeft = market.endTs - now;
                    const minutesLeft = Math.max(0, Math.floor(timeLeft / 60));
                    const secondsLeft = Math.max(0, timeLeft % 60);

                    return (
                      <div
                        key={`legacy-bet-${market.publicKey.toString()}-${index}`}
                        className="apple-card p-2 mb-2 border border-border"
                      >
                        <div className="flex justify-between items-center mb-1">
                          <div className="text-xs text-white font-medium flex items-center gap-1">
                            {market.symbol}
                            <span className="text-gray-400 text-[10px]">LEGACY</span>
                          </div>
                          <div className="flex items-center gap-1 text-xs font-medium text-green-500">
                            <Target className="w-3 h-3" />
                            {`${minutesLeft}m ${secondsLeft}s`}
                          </div>
                        </div>

                        <div className="flex justify-between items-center mb-0.5">
                          <div className="text-xs text-muted-foreground">
                            Side: <span className={`font-medium ${position.side === 'Up' ? 'text-green-500' : 'text-red-400'}`}>
                              {position.side}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Bet: {(position.grossLamports / 1e9).toFixed(3)} SOL
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
              ) : (
                <div className="text-center text-gray-500 text-xs py-4 italic">
                  <Target className="w-4 h-4 mx-auto mb-2 opacity-50" />
                  No active bets
                </div>
              );
            })()}
          </div>

        </div>
      </div>

      {/* Add Meme Coin Modal */}
      {showAddMeme && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
          <div className="bg-black border border-gray-700 rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add Meme Coin</h3>
              <button
                onClick={() => setShowAddMeme(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Contract Address
                </label>
                <input
                  type="text"
                  value={newMemeAddress}
                  onChange={(e) => setNewMemeAddress(e.target.value)}
                  placeholder="Enter Solana token contract address..."
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:border-white"
                  disabled={isAddingMeme}
                />
                <p className="text-xs text-gray-400 mt-1">
                  Paste the contract address from DEXScreener or other sources
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowAddMeme(false)}
                  className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-md transition-colors"
                  disabled={isAddingMeme}
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddMemeCoin}
                  className="flex-1 px-4 py-2 bg-white text-black hover:bg-gray-200 rounded-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={isAddingMeme || !newMemeAddress.trim()}
                >
                  {isAddingMeme ? 'Adding...' : 'Add Meme'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Console Notification - Bottom Right */}
      {notification && (
        <div className="fixed bottom-5 right-5 bg-black border border-primary/50 text-primary p-4 font-space-mono text-xs z-[9999] max-w-[350px] min-w-[280px] rounded-lg shadow-lg">
          <div className="text-xs text-gray-500 mb-2 border-b border-gray-700 pb-1">
            thirteen. CONSOLE
          </div>

          <div className="text-sm font-medium mb-1.5 text-white">
            {notification.type === 'success' ? (
              <CheckCircle className="w-4 h-4 inline mr-2 text-green-400" />
            ) : notification.type === 'error' ? (
              <X className="w-4 h-4 inline mr-2 text-red-400" />
            ) : (
              <Circle className="w-4 h-4 inline mr-2 text-blue-400" />
            )} {notification.message}
          </div>

          {notification.signature && (
            <div className="text-xs text-muted-foreground mb-1.5">
              TX: {notification.signature.slice(0, 12)}...{notification.signature.slice(-12)}
            </div>
          )}

          <div className="text-xs text-gray-500 border-t border-gray-700 pt-1 flex justify-between items-center">
            <span>{new Date().toLocaleTimeString()}</span>
            <button
              onClick={() => setNotification(null)}
              className="bg-transparent border-none text-gray-500 cursor-pointer text-xs px-1 py-0.5 rounded hover:text-green-500 transition-colors"
            >
              [CLOSE]
            </button>
          </div>
        </div>
      )}

    </div>
  );
}