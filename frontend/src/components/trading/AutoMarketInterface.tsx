"use client";

import React, { useState } from 'react';
import { useMarketCycle } from '@/hooks/useMarketCycle';
import { Button } from '@/components/ui/button';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  Target,
  Circle,
  Lock,
  Zap,
  Timer,
  DollarSign
} from 'lucide-react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useToast } from '@/hooks/use-toast';

export const AutoMarketInterface: React.FC = () => {
  const {
    phase,
    timeRemaining,
    currentAsset,
    startPrice,
    currentPrice,
    priceChange,
    priceChangePercent,
    cycleNumber,
    isLoading,
    getPhaseDisplayName,
    getPhaseColor,
    formatTimeRemaining,
    canPlaceBet
  } = useMarketCycle();

  const { connected } = useWallet();
  const { toast } = useToast();

  const [betAmount, setBetAmount] = useState<number>(0.1);
  const [selectedSide, setSelectedSide] = useState<'UP' | 'DOWN' | null>(null);

  // Predefined bet amounts
  const betAmounts = [0.1, 0.5, 1.0, 2.5];

  // Calculate if price movement exceeds threshold
  const THRESHOLD = 0.25; // 0.25%
  const isWinning = Math.abs(priceChangePercent) >= THRESHOLD;
  const winningSide = priceChangePercent >= THRESHOLD ? 'UP' :
                      priceChangePercent <= -THRESHOLD ? 'DOWN' : null;

  // Handle bet placement
  const handlePlaceBet = async (side: 'UP' | 'DOWN') => {
    if (!connected) {
      toast({
        title: "Wallet not connected",
        description: "Please connect your wallet to place bets",
        variant: "destructive"
      });
      return;
    }

    if (!canPlaceBet()) {
      toast({
        title: "Betting not available",
        description: "Market is not in betting phase",
        variant: "destructive"
      });
      return;
    }

    try {
      // TODO: Implement actual betting logic via smart contract
      // For now, just show success message
      toast({
        title: "Bet placed successfully!",
        description: `${betAmount} SOL bet on ${side} for ${currentAsset.symbol}`,
        variant: "default"
      });

      console.log(`Bet placed: ${betAmount} SOL on ${side} for ${currentAsset.symbol}`);
    } catch (error) {
      console.error('Error placing bet:', error);
      toast({
        title: "Bet failed",
        description: "Failed to place bet. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Format price display
  const formatPrice = (price: number): string => {
    if (price === 0) return '$0.00';
    if (price < 1) return `$${price.toFixed(6)}`;
    if (price < 100) return `$${price.toFixed(4)}`;
    return `$${price.toFixed(2)}`;
  };

  // Get phase emoji
  const getPhaseEmoji = () => {
    switch (phase) {
      case 'betting': return '🎯';
      case 'resolution': return '🔒';
      case 'cooldown': return '⏸️';
      default: return '⏳';
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 space-y-6">
      {/* Header with Phase Status */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold">Auto Markets</h1>
        <p className="text-gray-400 text-sm">Continuous 13-minute prediction cycles</p>
      </div>

      {/* Phase Status Card */}
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <span className="text-2xl">{getPhaseEmoji()}</span>
            <div>
              <h2 className={`text-lg font-bold ${getPhaseColor(phase)}`}>
                {getPhaseDisplayName(phase)}
              </h2>
              <p className="text-gray-400 text-sm">Cycle #{cycleNumber}</p>
            </div>
          </div>

          <div className="text-right">
            <div className="flex items-center space-x-2">
              <Timer className="w-4 h-4 text-gray-400" />
              <span className="text-xl font-mono font-bold">
                {formatTimeRemaining(timeRemaining)}
              </span>
            </div>
            <p className="text-xs text-gray-400">remaining</p>
          </div>
        </div>

        {/* Current Market Info */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-zinc-700">
          <div className="text-center">
            <p className="text-sm text-gray-400">Current Market</p>
            <p className="text-lg font-bold text-white">{currentAsset.symbol}</p>
            <p className="text-xs text-gray-400">{currentAsset.name}</p>
          </div>

          <div className="text-center">
            <p className="text-sm text-gray-400">Start Price</p>
            <p className="text-lg font-mono font-bold text-white">
              {formatPrice(startPrice)}
            </p>
          </div>

          <div className="text-center">
            <p className="text-sm text-gray-400">Current Price</p>
            <p className="text-lg font-mono font-bold text-white">
              {formatPrice(currentPrice)}
            </p>
          </div>
        </div>
      </div>

      {/* Price Movement Display */}
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-6">
        <div className="text-center mb-4">
          <h3 className="text-lg font-bold mb-2">Price Movement</h3>
          <p className="text-sm text-gray-400">Win condition: ±0.25% movement</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Price Change */}
          <div className="text-center">
            <p className="text-sm text-gray-400">Price Change</p>
            <p className={`text-xl font-mono font-bold ${
              priceChange >= 0 ? 'text-green-500' : 'text-red-400'
            }`}>
              {priceChange >= 0 ? '+' : ''}{formatPrice(Math.abs(priceChange))}
            </p>
          </div>

          {/* Percentage Change */}
          <div className="text-center">
            <p className="text-sm text-gray-400">Percentage</p>
            <p className={`text-2xl font-bold ${
              priceChangePercent >= 0 ? 'text-green-500' : 'text-red-400'
            }`}>
              {priceChangePercent >= 0 ? '+' : ''}{priceChangePercent.toFixed(3)}%
            </p>
          </div>

          {/* Winning Side */}
          <div className="text-center">
            <p className="text-sm text-gray-400">Current Leader</p>
            {isWinning ? (
              <div className={`flex items-center justify-center space-x-2 ${
                winningSide === 'UP' ? 'text-green-500' : 'text-red-400'
              }`}>
                {winningSide === 'UP' ? (
                  <TrendingUp className="w-5 h-5" />
                ) : (
                  <TrendingDown className="w-5 h-5" />
                )}
                <span className="text-xl font-bold">{winningSide}</span>
              </div>
            ) : (
              <p className="text-gray-400">No winner yet</p>
            )}
          </div>
        </div>

        {/* Threshold Indicator */}
        <div className="mt-4 pt-4 border-t border-zinc-700">
          <div className="flex items-center justify-center space-x-4">
            <div className="flex items-center space-x-2">
              <Target className="w-4 h-4 text-yellow-500" />
              <span className="text-sm">Threshold: ±0.25%</span>
            </div>
            <div className={`px-3 py-1 rounded-full text-xs font-bold ${
              isWinning
                ? 'bg-green-500/20 text-green-500 border border-green-500/30'
                : 'bg-gray-500/20 text-gray-400 border border-gray-500/30'
            }`}>
              {isWinning ? '✓ THRESHOLD MET' : '○ Below Threshold'}
            </div>
          </div>
        </div>
      </div>

      {/* Betting Interface */}
      {phase === 'betting' && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-6">
          <h3 className="text-lg font-bold mb-4 text-center">Place Your Bet</h3>

          {!connected ? (
            <div className="text-center">
              <p className="text-gray-400 mb-4">Connect your wallet to start betting</p>
              <WalletMultiButton />
            </div>
          ) : (
            <div className="space-y-4">
              {/* Bet Amount Selection */}
              <div>
                <p className="text-sm text-gray-400 mb-2">Bet Amount (SOL)</p>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {betAmounts.map(amount => (
                    <Button
                      key={amount}
                      variant={betAmount === amount ? "default" : "outline"}
                      size="sm"
                      onClick={() => setBetAmount(amount)}
                      className="font-mono"
                    >
                      {amount}
                    </Button>
                  ))}
                </div>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={betAmount}
                  onChange={(e) => setBetAmount(parseFloat(e.target.value) || 0.1)}
                  className="w-full px-3 py-2 bg-zinc-800 border border-zinc-600 rounded-lg text-white font-mono"
                  placeholder="Custom amount..."
                />
              </div>

              {/* Betting Buttons */}
              <div className="grid grid-cols-2 gap-4">
                <Button
                  onClick={() => handlePlaceBet('UP')}
                  disabled={isLoading || !canPlaceBet()}
                  className="bg-green-600 hover:bg-green-700 text-white py-6 text-lg font-bold space-y-2 flex flex-col"
                >
                  <div className="flex items-center space-x-2">
                    <TrendingUp className="w-6 h-6" />
                    <span>BET UP</span>
                  </div>
                  <span className="text-sm opacity-80">Price will rise ≥0.25%</span>
                </Button>

                <Button
                  onClick={() => handlePlaceBet('DOWN')}
                  disabled={isLoading || !canPlaceBet()}
                  className="bg-red-600 hover:bg-red-700 text-white py-6 text-lg font-bold space-y-2 flex flex-col"
                >
                  <div className="flex items-center space-x-2">
                    <TrendingDown className="w-6 h-6" />
                    <span>BET DOWN</span>
                  </div>
                  <span className="text-sm opacity-80">Price will fall ≤-0.25%</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Resolution Phase Info */}
      {phase === 'resolution' && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-6 text-center">
          <div className="flex items-center justify-center space-x-2 mb-2">
            <Lock className="w-6 h-6 text-yellow-500" />
            <h3 className="text-lg font-bold text-yellow-500">Market Resolving</h3>
          </div>
          <p className="text-gray-300">
            Checking final price movement to determine winners...
          </p>
          {isWinning && winningSide && (
            <div className="mt-3">
              <p className="text-sm text-gray-400">Preliminary Result:</p>
              <p className={`text-xl font-bold ${
                winningSide === 'UP' ? 'text-green-500' : 'text-red-400'
              }`}>
                {winningSide} WINS
              </p>
            </div>
          )}
        </div>
      )}

      {/* Cooldown Phase Info */}
      {phase === 'cooldown' && (
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-6 text-center">
          <div className="flex items-center justify-center space-x-2 mb-2">
            <Circle className="w-6 h-6 text-blue-500 animate-spin" />
            <h3 className="text-lg font-bold text-blue-500">Preparing Next Market</h3>
          </div>
          <p className="text-gray-300">
            Next market starting soon...
          </p>
        </div>
      )}

      {/* Footer Info */}
      <div className="text-center text-sm text-gray-400 space-y-1">
        <p>🚀 Automatic markets every 13 minutes</p>
        <p>📈 12.5min betting • 30s resolution • 10s cooldown</p>
        <p>💰 1% fee • Proportional payouts • 0.25% threshold</p>
      </div>
    </div>
  );
};