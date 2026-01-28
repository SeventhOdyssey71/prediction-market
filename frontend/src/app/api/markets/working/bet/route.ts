import { NextRequest, NextResponse } from 'next/server';

// Simple in-memory storage for working market bets
const workingBets: Map<string, any[]> = new Map();

export async function POST(request: NextRequest) {
  try {
    const { marketId, side, amount, walletAddress } = await request.json();

    if (!marketId || !side || !amount || !walletAddress) {
      return NextResponse.json({
        success: false,
        error: 'Missing required fields'
      }, { status: 400 });
    }

    console.log(`🎲 Recording working bet: ${amount} SOL ${side} on market ${marketId}`);

    // Get existing bets for this market
    const existingBets = workingBets.get(marketId) || [];

    // Create new bet
    const newBet = {
      id: `bet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      walletAddress,
      side,
      amount: parseFloat(amount),
      timestamp: Date.now(),
      signature: `working-bet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    };

    // Add to bets
    existingBets.push(newBet);
    workingBets.set(marketId, existingBets);

    console.log(` Working bet recorded: ${newBet.signature}`);

    return NextResponse.json({
      success: true,
      bet: newBet,
      signature: newBet.signature
    });

  } catch (error: any) {
    console.error('❌ Failed to record working bet:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Failed to record bet'
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const marketId = url.searchParams.get('marketId');
    const walletAddress = url.searchParams.get('walletAddress');

    if (marketId) {
      // Get bets for specific market
      const bets = workingBets.get(marketId) || [];

      if (walletAddress) {
        // Filter by wallet address
        const userBets = bets.filter(bet => bet.walletAddress === walletAddress);
        return NextResponse.json({
          success: true,
          bets: userBets
        });
      }

      return NextResponse.json({
        success: true,
        bets
      });
    }

    // Get all bets
    const allBets: Record<string, any[]> = {};
    for (const [marketId, bets] of Array.from(workingBets.entries())) {
      allBets[marketId] = bets;
    }

    return NextResponse.json({
      success: true,
      allBets
    });

  } catch (error: any) {
    console.error('❌ Failed to get working bets:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Failed to get bets'
    }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { signature, status, payout } = await request.json();

    if (!signature || !status) {
      return NextResponse.json({
        success: false,
        error: 'Missing required fields: signature and status'
      }, { status: 400 });
    }

    console.log(`🔄 Updating bet status: ${signature} → ${status}`);

    // Find and update the bet in memory storage
    let betFound = false;
    for (const [marketId, bets] of Array.from(workingBets.entries())) {
      const betIndex = bets.findIndex(bet => bet.signature === signature);
      if (betIndex !== -1) {
        // Update bet status and payout
        bets[betIndex].status = status;
        if (payout !== undefined) {
          bets[betIndex].payout = payout;
        }
        bets[betIndex].updatedAt = Date.now();

        workingBets.set(marketId, bets);
        betFound = true;

        console.log(` Updated bet ${signature}: status=${status}${payout ? `, payout=${payout.toFixed(4)} SOL` : ''}`);
        break;
      }
    }

    if (!betFound) {
      console.warn(`⚠️ Bet not found: ${signature}`);
      return NextResponse.json({
        success: false,
        error: 'Bet not found'
      }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Bet updated successfully'
    });

  } catch (error: any) {
    console.error('❌ Failed to update bet:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Failed to update bet'
    }, { status: 500 });
  }
}