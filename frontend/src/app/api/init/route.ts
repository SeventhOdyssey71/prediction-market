import { NextRequest, NextResponse } from 'next/server';
import { Keypair, PublicKey } from '@solana/web3.js';
import { createSol13Client } from '@/lib/sol13-client';

// Admin wallet for initialization
const ADMIN_PRIVATE_KEY = process.env.ADMIN_PRIVATE_KEY;

if (!ADMIN_PRIVATE_KEY) {
  throw new Error('ADMIN_PRIVATE_KEY environment variable is required');
}

// Parse the private key array
const privateKeyArray = JSON.parse(ADMIN_PRIVATE_KEY);
const adminKeypair = Keypair.fromSecretKey(new Uint8Array(privateKeyArray));

// Create admin wallet adapter
const adminWallet = {
  publicKey: adminKeypair.publicKey,
  signTransaction: async (tx: any) => {
    if ('partialSign' in tx) {
      tx.partialSign(adminKeypair);
    } else {
      tx.sign([adminKeypair]);
    }
    return tx;
  },
  signAllTransactions: async (txs: any[]) => {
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

export async function POST(request: NextRequest) {
  try {
    console.log('🔧 Initializing SOL13 platform configuration...');
    console.log(`   Admin wallet: ${adminKeypair.publicKey.toString()}`);

    // Initialize client with admin wallet
    const client = await createSol13Client(adminWallet);

    // Check if config already exists
    console.log('🔍 Checking if config already exists...');
    const existingConfig = await client.getConfig();
    if (existingConfig) {
      console.log(' Platform config already exists!');
      return NextResponse.json({
        success: true,
        message: 'Platform configuration already exists',
        config: {
          authority: existingConfig.authority.toString(),
          feeBps: existingConfig.feeBps,
          minBetLamports: existingConfig.minBetLamports,
        }
      });
    }

    console.log('⚙️  Initializing new config with standard parameters...');

    // Initialize config
    const signature = await client.initializeConfig({
      feeBps: 200, // 2% fee
      referralShareBps: 5000, // 50% of fees go to referrers
      minBetLamports: 1000000, // 0.001 SOL minimum bet
      maxStalenessSeconds: 300, // 5 minutes max staleness
      secondaryRevenueReceiver: adminKeypair.publicKey,
    });

    console.log(` Platform configuration initialized!`);
    console.log(`   Transaction: ${signature}`);

    return NextResponse.json({
      success: true,
      message: 'Platform configuration initialized successfully',
      signature,
      config: {
        authority: adminKeypair.publicKey.toString(),
        feeBps: 200,
        minBetLamports: 1000000,
      }
    });

  } catch (error: any) {
    console.error('❌ Failed to initialize platform config:', error);

    return NextResponse.json({
      success: false,
      error: error.message || 'Platform initialization failed'
    }, { status: 500 });
  }
}

export async function GET() {
  try {
    // Check initialization status
    const client = await createSol13Client(adminWallet);
    const config = await client.getConfig();

    if (config) {
      return NextResponse.json({
        initialized: true,
        config: {
          authority: config.authority.toString(),
          feeBps: config.feeBps,
          minBetLamports: config.minBetLamports,
          paused: config.paused,
        }
      });
    } else {
      return NextResponse.json({
        initialized: false,
        message: 'Platform not initialized yet'
      });
    }
  } catch (error: any) {
    return NextResponse.json({
      error: error.message
    }, { status: 500 });
  }
}