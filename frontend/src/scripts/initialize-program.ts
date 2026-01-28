import { Connection, PublicKey, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { AnchorProvider, Wallet } from '@coral-xyz/anchor';
import { Sol13Client } from '../lib/sol13-client';
import fs from 'fs';
import path from 'path';

async function initializeProgram() {
  console.log('🚀 Initializing Sol13 Program...');

  // Connect to mainnet
  const connection = new Connection('https://solana.drpc.org', 'confirmed');

  // Load wallet
  const walletPath = path.join(process.env.HOME || '', '.config/solana/id.json');
  const walletKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(walletPath, 'utf8')))
  );
  const wallet = new Wallet(walletKeypair);

  console.log(`📝 Authority: ${wallet.publicKey.toString()}`);

  // Check balance
  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`💰 Balance: ${balance / LAMPORTS_PER_SOL} SOL`);

  if (balance < 0.1 * LAMPORTS_PER_SOL) {
    console.log('❌ Insufficient balance. Need at least 0.1 SOL for initialization');
    process.exit(1);
  }

  // Create client with connection and wallet
  const client = new Sol13Client(connection, wallet);

  // Initialize the client
  await client.initialize();
  console.log(' Sol13Client initialized');

  try {
    console.log('🔧 Calling initialize_config...');

    // Initialize with reasonable parameters
    const tx = await client.initializeConfig({
      feeBps: 100,           // 1% fee
      referralShareBps: 2500, // 25% of fees go to referrer
      minBetLamports: 0.01 * LAMPORTS_PER_SOL, // 0.01 SOL minimum bet
      maxStalenessSeconds: 60, // 60 seconds max price staleness
      secondaryRevenueReceiver: wallet.publicKey, // Use wallet as secondary revenue receiver
    });

    console.log(' Program initialized successfully!');
    console.log(`📄 Transaction: https://explorer.solana.com/tx/${tx}`);

  } catch (error: any) {
    console.error('❌ Initialization failed:', error.message);
    if (error.logs) {
      console.error('📋 Transaction logs:', error.logs);
    }
    process.exit(1);
  }
}

initializeProgram().catch(console.error);