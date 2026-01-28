import { NextRequest, NextResponse } from 'next/server';
import { Connection, Keypair } from '@solana/web3.js';
import { AnchorWallet } from '@solana/wallet-adapter-react';
import { createSol13Client } from '@/lib/sol13-client';

// Admin wallet for market management
const ADMIN_PRIVATE_KEY = process.env.ADMIN_PRIVATE_KEY;

if (!ADMIN_PRIVATE_KEY) {
  throw new Error('ADMIN_PRIVATE_KEY environment variable is required');
}

const privateKeyArray = JSON.parse(ADMIN_PRIVATE_KEY);
const adminKeypair = Keypair.fromSecretKey(new Uint8Array(privateKeyArray));

const adminWallet: AnchorWallet = {
  publicKey: adminKeypair.publicKey,
  signTransaction: async (tx) => {
    if ('partialSign' in tx) {
      tx.partialSign(adminKeypair);
    } else {
      tx.sign([adminKeypair]);
    }
    return tx;
  },
  signAllTransactions: async (txs) => {
    txs.forEach(tx => {
      if ('partialSign' in tx) {
        tx.partialSign(adminKeypair);
      } else {
        tx.sign([adminKeypair]);
      }
    });
    return txs;
  }
};

const ASSETS = ['SOL/USD', 'BTC/USD', 'ETH/USD'];

export async function POST(request: NextRequest) {
  try {
    console.log('🤖 Auto-managing markets...');

    const client = await createSol13Client(adminWallet);
    const now = Math.floor(Date.now() / 1000);

    const results = {
      resolvedMarkets: [] as string[],
      createdMarkets: [] as string[],
      errors: [] as string[]
    };

    // 1. First, resolve any expired markets
    try {
      const allMarkets = await client.getAllMarkets();
      const expiredMarkets = allMarkets.filter(market =>
        market.state === 'Open' &&
        now >= market.endTs &&
        (now - market.endTs) < (60 * 60) // Only resolve markets expired within last hour
      );

      console.log(`🔄 Found ${expiredMarkets.length} expired markets to resolve`);

      for (const market of expiredMarkets.slice(0, 5)) { // Limit to 5 per run
        try {
          console.log(`⚡ Resolving ${market.symbol || 'unknown'} market`);
          const signature = await client.resolveMarket(market.publicKey);
          results.resolvedMarkets.push(`${market.symbol}: ${signature}`);

          // Small delay between resolutions
          await new Promise(resolve => setTimeout(resolve, 2000));
        } catch (error: any) {
          console.error(`Failed to resolve market:`, error);
          results.errors.push(`Resolve failed for ${market.symbol}: ${error.message}`);
        }
      }
    } catch (error: any) {
      results.errors.push(`Market resolution check failed: ${error.message}`);
    }

    // 2. Then, create missing markets for each asset
    try {
      const activeMarkets = await client.getActiveMarkets();

      for (const asset of ASSETS) {
        try {
          // Check if there's an active market for this asset
          const activeMarket = activeMarkets.find(m =>
            m.symbol === asset &&
            m.state === 'Open' &&
            now < m.lockTs // Market not locked yet
          );

          if (!activeMarket) {
            console.log(`📈 Creating new market for ${asset}`);
            const signature = await client.createMarket({ assetSymbol: asset });
            results.createdMarkets.push(`${asset}: ${signature}`);

            // Delay between market creations
            await new Promise(resolve => setTimeout(resolve, 3000));
          } else {
            const timeLeft = Math.max(0, activeMarket.lockTs - now);
            const minutesLeft = Math.floor(timeLeft / 60);
            console.log(` Active market exists for ${asset} (${minutesLeft}min left)`);
          }
        } catch (error: any) {
          console.error(`Failed to create market for ${asset}:`, error);
          results.errors.push(`Creation failed for ${asset}: ${error.message}`);
        }
      }
    } catch (error: any) {
      results.errors.push(`Market creation check failed: ${error.message}`);
    }

    console.log('🎯 Auto-management completed:', results);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      results
    });

  } catch (error: any) {
    console.error('❌ Auto-management failed:', error);

    return NextResponse.json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    }, { status: 500 });
  }
}

export async function GET() {
  try {
    // Health check endpoint
    const client = await createSol13Client(adminWallet);
    const activeMarkets = await client.getActiveMarkets();

    return NextResponse.json({
      status: 'Auto-management API is running',
      timestamp: new Date().toISOString(),
      adminWallet: adminKeypair.publicKey.toString(),
      activeMarkets: activeMarkets.length,
      activeAssets: activeMarkets.map(m => m.symbol)
    });
  } catch (error: any) {
    return NextResponse.json({
      error: error.message
    }, { status: 500 });
  }
}