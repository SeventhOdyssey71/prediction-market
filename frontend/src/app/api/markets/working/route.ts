import { NextRequest, NextResponse } from 'next/server';
import { Connection } from '@solana/web3.js';
import { SimpleMarketCreator } from '@/lib/simple-market-creator';

// Admin wallet for market creation
const ADMIN_PRIVATE_KEY = process.env.ADMIN_PRIVATE_KEY;

if (!ADMIN_PRIVATE_KEY) {
  throw new Error('ADMIN_PRIVATE_KEY environment variable is required');
}

// Global market creator instance
let marketCreator: SimpleMarketCreator | null = null;

function getMarketCreator(): SimpleMarketCreator {
  if (!marketCreator) {
    // Use a simple mainnet connection
    const connection = new Connection('https://api.mainnet-beta.solana.com', {
      commitment: 'confirmed',
    });

    marketCreator = new SimpleMarketCreator(connection, ADMIN_PRIVATE_KEY!);
  }

  return marketCreator;
}

export async function POST(request: NextRequest) {
  try {
    const { symbol } = await request.json();

    if (!symbol) {
      return NextResponse.json({ error: 'Symbol is required' }, { status: 400 });
    }

    console.log(`🎯 Creating working market for ${symbol}...`);

    const creator = getMarketCreator();
    const market = await creator.createWorkingMarket(symbol);

    return NextResponse.json({
      success: true,
      message: `Working market created for ${symbol}`,
      market: {
        publicKey: market.publicKey.toString(),
        symbol: market.symbol,
        startTime: market.startTime,
        endTime: market.endTime,
        lockTime: market.lockTime,
        startPrice: market.startPrice,
        state: market.state,
        outcome: market.outcome,
        totalPool: market.totalPool,
        upBets: market.upBets,
        downBets: market.downBets,
      }
    });

  } catch (error: any) {
    console.error('❌ Working market creation failed:', error);

    return NextResponse.json({
      success: false,
      error: error.message || 'Working market creation failed'
    }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    console.log('🔄 Resetting working markets with correct timing...');

    // Reset the market creator to force recreation
    marketCreator = null;
    const creator = getMarketCreator();

    // Create fresh markets
    const markets = await creator.createAllMarkets();

    return NextResponse.json({
      success: true,
      message: 'Markets reset successfully',
      markets: markets.map(market => ({
        publicKey: market.publicKey.toString(),
        symbol: market.symbol,
        startTime: market.startTime,
        endTime: market.endTime,
        lockTime: market.lockTime,
        startPrice: market.startPrice,
        state: market.state,
        outcome: market.outcome,
        totalPool: market.totalPool,
        upBets: market.upBets,
        downBets: market.downBets,
      }))
    });

  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || 'Market reset failed'
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const symbol = url.searchParams.get('symbol');

    const creator = getMarketCreator();

    if (symbol) {
      // Get specific market
      const market = await creator.getMarketBySymbol(symbol);

      if (!market) {
        // Create it if it doesn't exist
        console.log(`🎯 Auto-creating missing market for ${symbol}...`);
        const newMarket = await creator.createWorkingMarket(symbol);

        return NextResponse.json({
          success: true,
          market: {
            publicKey: newMarket.publicKey.toString(),
            symbol: newMarket.symbol,
            startTime: newMarket.startTime,
            endTime: newMarket.endTime,
            lockTime: newMarket.lockTime,
            startPrice: newMarket.startPrice,
            state: newMarket.state,
            outcome: newMarket.outcome,
            totalPool: newMarket.totalPool,
            upBets: newMarket.upBets,
            downBets: newMarket.downBets,
          }
        });
      }

      return NextResponse.json({
        success: true,
        market: {
          publicKey: market.publicKey.toString(),
          symbol: market.symbol,
          startTime: market.startTime,
          endTime: market.endTime,
          lockTime: market.lockTime,
          startPrice: market.startPrice,
          state: market.state,
          outcome: market.outcome,
          totalPool: market.totalPool,
          upBets: market.upBets,
          downBets: market.downBets,
        }
      });
    } else {
      // Get all markets - auto-create if none exist
      let markets = await creator.getActiveMarkets();

      if (markets.length === 0) {
        console.log('🎯 No markets found. Auto-creating all markets...');
        markets = await creator.createAllMarkets();
      }

      return NextResponse.json({
        success: true,
        markets: markets.map(market => ({
          publicKey: market.publicKey.toString(),
          symbol: market.symbol,
          startTime: market.startTime,
          endTime: market.endTime,
          lockTime: market.lockTime,
          startPrice: market.startPrice,
          state: market.state,
          outcome: market.outcome,
          totalPool: market.totalPool,
          upBets: market.upBets,
          downBets: market.downBets,
        }))
      });
    }

  } catch (error: any) {
    console.error('❌ Get working markets failed:', error);

    return NextResponse.json({
      success: false,
      error: error.message || 'Get working markets failed'
    }, { status: 500 });
  }
}