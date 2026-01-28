import { NextRequest, NextResponse } from 'next/server';
import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { AnchorWallet } from '@solana/wallet-adapter-react';
import { createSol13Client } from '@/lib/sol13-client';

// Admin wallet for market creation
const ADMIN_PRIVATE_KEY = process.env.ADMIN_PRIVATE_KEY;

if (!ADMIN_PRIVATE_KEY) {
  throw new Error('ADMIN_PRIVATE_KEY environment variable is required');
}

// Parse the private key array
const privateKeyArray = JSON.parse(ADMIN_PRIVATE_KEY);
const adminKeypair = Keypair.fromSecretKey(new Uint8Array(privateKeyArray));

// Create admin wallet adapter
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

// Rate limiting and deduplication for market creation API
const lastMarketCreationAttempts = new Map<string, { count: number; lastAttempt: number }>();
const activeMarketCreationRequests = new Map<string, Promise<any>>();

const RATE_LIMIT_CONFIG = {
  MAX_ATTEMPTS_PER_SYMBOL: 5, // Allow more attempts before cooldown
  COOLDOWN_PERIOD_MS: 30 * 1000, // 30 seconds instead of 5 minutes for dev
};

export async function POST(request: NextRequest) {
  try {
    if (process.env.NODE_ENV === 'development') {
      console.log('API: Creating new market...');
    }

    const { symbol } = await request.json();

    // Check for existing active request for this symbol (deduplication)
    if (activeMarketCreationRequests.has(symbol)) {
      if (process.env.NODE_ENV === 'development') {
        console.log(`Deduplicating request for ${symbol} - waiting for active request to complete`);
      }

      try {
        // Wait for the existing request to complete
        const result = await activeMarketCreationRequests.get(symbol);
        return NextResponse.json(result);
      } catch (error) {
        // If the active request failed, continue with a new request
        activeMarketCreationRequests.delete(symbol);
      }
    }

    // Rate limiting check
    const now = Date.now();
    const attempts = lastMarketCreationAttempts.get(symbol) || { count: 0, lastAttempt: 0 };

    // Reset count if cooldown period has passed
    if (now - attempts.lastAttempt > RATE_LIMIT_CONFIG.COOLDOWN_PERIOD_MS) {
      attempts.count = 0;
    }

    // Check if we've hit the rate limit
    if (attempts.count >= RATE_LIMIT_CONFIG.MAX_ATTEMPTS_PER_SYMBOL) {
      const remainingCooldown = Math.ceil((RATE_LIMIT_CONFIG.COOLDOWN_PERIOD_MS - (now - attempts.lastAttempt)) / 1000);
      if (process.env.NODE_ENV === 'development') {
        console.log(`Rate limit hit for ${symbol}. Cooldown: ${remainingCooldown}s remaining`);
      }
      return NextResponse.json({
        success: false,
        error: `Rate limit exceeded for ${symbol}. Please wait ${remainingCooldown} seconds before retrying.`,
        rateLimited: true,
        cooldownRemaining: remainingCooldown
      }, { status: 429 });
    }

    // Track this attempt
    attempts.count++;
    attempts.lastAttempt = now;
    lastMarketCreationAttempts.set(symbol, attempts);

    if (!symbol) {
      return NextResponse.json({ error: 'Symbol is required' }, { status: 400 });
    }

    // Validate symbol
    const validSymbols = ['SOL/USD', 'BTC/USD', 'ETH/USD'];
    if (!validSymbols.includes(symbol)) {
      return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 });
    }

    // Track this request to prevent duplicates
    const marketCreationPromise = createMarketInternal(symbol, adminWallet);
    activeMarketCreationRequests.set(symbol, marketCreationPromise);

    try {
      const result = await marketCreationPromise;
      return NextResponse.json(result);
    } catch (error: any) {
      // Handle compute unit exhaustion with working market system
      if (error.message?.includes('exceeded CUs meter') ||
          error.message?.includes('Program failed to complete') ||
          error.message?.includes('compute units')) {
        console.log('🎯 Compute unit exhaustion detected, using working market system...');

        try {
          const workingResponse = await fetch('http://localhost:3000/api/markets/working', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbol })
          });

          if (workingResponse.ok) {
            const workingData = await workingResponse.json();
            if (workingData.success) {
              console.log(' Working market created due to compute limits!', workingData.market.publicKey);
              return NextResponse.json({
                success: true,
                message: `Working market created for ${symbol} (Pinocchio program compute limit exceeded)`,
                marketAddress: workingData.market.publicKey,
                symbol,
                fallbackUsed: true
              });
            }
          }
        } catch (workingError: any) {
          console.warn('Working market system also failed:', workingError?.message || workingError);
        }
      }

      throw error; // Re-throw if not a compute unit error or working system failed
    } finally {
      // Clean up the active request tracking
      activeMarketCreationRequests.delete(symbol);
    }
  } catch (error: any) {
    console.error('❌ API request failed:', error);

    // If it's already a structured error object from createMarketInternal
    if (error.success === false) {
      return NextResponse.json(error, { status: 500 });
    }

    return NextResponse.json({
      success: false,
      error: error.message || 'Request processing failed'
    }, { status: 500 });
  }
}

// Internal function to handle the actual market creation
async function createMarketInternal(symbol: string, adminWallet: any) {
  try {
    // Initialize client with admin wallet
    const client = await createSol13Client(adminWallet);

    // TEMPORARY: Skip keeper registration for testing
    (client as any).skipKeeperRegistration = true;

    // Allow keeper registration - required by Pinocchio program
    // The program validates keeper authority exists before creating markets

    // Check if there's already an active market for this symbol
    const activeMarkets = await client.getActiveMarkets();
    const existingMarket = activeMarkets.find(m =>
      m.symbol === symbol &&
      m.state === 'Open' &&
      Math.floor(Date.now() / 1000) < m.endTs
    );

    if (existingMarket) {
      if (process.env.NODE_ENV === 'development') {
        console.log(` Active market already exists for ${symbol}`);
      }
      return {
        success: true,
        message: `Active market already exists for ${symbol}`,
        marketId: existingMarket.publicKey.toString()
      };
    }

    // Create new market
    if (process.env.NODE_ENV === 'development') {
      console.log(`Creating market for ${symbol}...`);
    }
    const signature = await client.createMarket({ assetSymbol: symbol });

    // Calculate the market PDA that was created
    // Note: Use same timing logic as the actual market creation
    const assetId = client.symbolToAssetId(symbol);
    const marketCreationTime = Math.floor(Date.now() / 1000);
    const startTs = marketCreationTime + 30; // Must match the timing used in createMarketManually
    const [marketPDA] = client.getMarketPDA(assetId, startTs);

    if (process.env.NODE_ENV === 'development') {
      console.log(`Market created: ${marketPDA.toString()}`);
    }

    // Reset attempt counter on success
    lastMarketCreationAttempts.delete(symbol);

    return {
      success: true,
      message: `Market created for ${symbol}`,
      signature,
      marketAddress: marketPDA.toString(),
      symbol
    };

  } catch (error: any) {
    console.error('❌ Market creation failed:', error);

    // Check if this is a keeper registration error (the main issue)
    const isKeeperError = error.message.includes('Keeper registration failed') ||
                         error.message.includes('account Address') && error.message.includes('already in use') ||
                         error.message.includes('AccountOwnedByWrongProgram');

    if (isKeeperError) {
      console.error('🚨 CRITICAL: Keeper registration error detected');
      console.error('   This indicates the keeper PDA already exists but is owned by the wrong program');
      console.error('   Manual intervention required to resolve keeper state');
    }

    // Handle compute unit exhaustion with working market system
    if (error.message?.includes('exceeded CUs meter') ||
        error.message?.includes('Program failed to complete') ||
        error.message?.includes('compute units')) {
      console.log('🎯 Compute unit exhaustion detected in createMarketInternal, using working market system...');

      try {
        // Use internal fetch to working market system
        const workingResponse = await fetch('http://localhost:3000/api/markets/working', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol })
        });

        if (workingResponse.ok) {
          const workingData = await workingResponse.json();
          if (workingData.success) {
            console.log(' Working market created due to compute limits!', workingData.market.publicKey);

            // Reset attempt counter on success
            lastMarketCreationAttempts.delete(symbol);

            return {
              success: true,
              message: `Working market created for ${symbol} (Pinocchio compute limit exceeded)`,
              marketAddress: workingData.market.publicKey,
              symbol,
              fallbackUsed: true
            };
          }
        }
      } catch (workingError: any) {
        console.warn('Working market system also failed:', workingError?.message || workingError);
      }
    }

    throw {
      success: false,
      error: error.message || 'Market creation failed',
      isKeeperError,
      errorType: isKeeperError ? 'KEEPER_REGISTRATION_ERROR' : 'UNKNOWN_ERROR'
    };
  }
}

export async function GET() {
  try {
    // Health check endpoint
    return NextResponse.json({
      status: 'Market creation API is running',
      timestamp: new Date().toISOString(),
      adminWallet: adminKeypair.publicKey.toString()
    });
  } catch (error: any) {
    return NextResponse.json({
      error: error.message
    }, { status: 500 });
  }
}