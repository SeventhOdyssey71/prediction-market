"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatPrice, formatTimeRemaining, formatOdds } from "@/lib/utils";
import { TrendingUp, TrendingDown, Clock, Users } from "lucide-react";

interface Market {
  id: number;
  assetSymbol: string;
  currentPrice: number;
  startingPrice: number;
  endTime: Date;
  totalYesStake: number;
  totalNoStake: number;
  totalBettors: number;
  status: "active" | "ended" | "resolved";
}

interface MarketCardProps {
  market: Market;
  onBet?: (marketId: number, side: "yes" | "no") => void;
}

export function MarketCard({ market, onBet }: MarketCardProps) {
  const totalStake = market.totalYesStake + market.totalNoStake;
  const yesOdds = totalStake > 0 ? market.totalYesStake / totalStake : 0.5;
  const noOdds = totalStake > 0 ? market.totalNoStake / totalStake : 0.5;

  const priceDirection = market.currentPrice > market.startingPrice ? "up" : "down";
  const priceChange = ((market.currentPrice - market.startingPrice) / market.startingPrice) * 100;

  const timeRemaining = formatTimeRemaining(market.endTime);
  const isActive = market.status === "active" && timeRemaining !== "Ended";

  return (
    <Card className="w-full max-w-sm transition-all hover:shadow-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between">
          <span className="text-lg font-bold">{market.assetSymbol}</span>
          <div className={`flex items-center space-x-1 ${
            priceDirection === "up" ? "text-green-600" : "text-red-600"
          }`}>
            {priceDirection === "up" ? (
              <TrendingUp className="h-4 w-4" />
            ) : (
              <TrendingDown className="h-4 w-4" />
            )}
            <span className="text-sm font-semibold">
              {priceChange > 0 ? "+" : ""}{priceChange.toFixed(2)}%
            </span>
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Current Price */}
        <div className="text-center">
          <div className="text-sm text-muted-foreground">Current Price</div>
          <div className="text-2xl font-bold">{formatPrice(market.currentPrice)}</div>
          <div className="text-xs text-muted-foreground">
            Started at {formatPrice(market.startingPrice)}
          </div>
        </div>

        {/* Time Remaining */}
        <div className="flex items-center justify-center space-x-2 text-sm">
          <Clock className="h-4 w-4" />
          <span className={`font-mono ${!isActive ? "text-red-600" : ""}`}>
            {timeRemaining}
          </span>
        </div>

        {/* Market Stats */}
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="text-center">
            <div className="text-muted-foreground">Total Pool</div>
            <div className="font-semibold">
              {((totalStake) / 1_000_000_000).toFixed(2)} SOL
            </div>
          </div>
          <div className="text-center">
            <div className="text-muted-foreground">Bettors</div>
            <div className="flex items-center justify-center space-x-1">
              <Users className="h-3 w-3" />
              <span className="font-semibold">{market.totalBettors}</span>
            </div>
          </div>
        </div>

        {/* Betting Options */}
        <div className="space-y-3">
          <div className="text-center text-sm font-medium text-muted-foreground">
            Will price go up in 10 minutes?
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="success"
              size="sm"
              disabled={!isActive}
              onClick={() => onBet?.(market.id, "yes")}
              className="flex flex-col space-y-1 h-auto py-3"
            >
              <span className="font-semibold">YES</span>
              <span className="text-xs opacity-90">
                {formatOdds(yesOdds)}
              </span>
            </Button>

            <Button
              variant="danger"
              size="sm"
              disabled={!isActive}
              onClick={() => onBet?.(market.id, "no")}
              className="flex flex-col space-y-1 h-auto py-3"
            >
              <span className="font-semibold">NO</span>
              <span className="text-xs opacity-90">
                {formatOdds(noOdds)}
              </span>
            </Button>
          </div>
        </div>

        {/* Market Status */}
        {!isActive && (
          <div className="text-center">
            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
              {market.status === "resolved" ? "Resolved" : "Ended"}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}