import { Connection, PublicKey, Keypair, LAMPORTS_PER_SOL, SystemProgram } from '@solana/web3.js';
import { AnchorProvider, Wallet } from '@coral-xyz/anchor';
import { Sol13Client } from '../lib/sol13-client';
import fs from 'fs';
import path from 'path';

async function registerKeeper() {
  console.log('🤖 Registering Keeper...');

  // Connect to mainnet
  const connection = new Connection('https://solana.drpc.org', 'confirmed');

  // Load the authority wallet (same as used for initialization)
  const walletPath = path.join(process.env.HOME || '', '.config/solana/id.json');
  const authorityKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(walletPath, 'utf8')))
  );
  const authorityWallet = new Wallet(authorityKeypair);

  console.log(`🔐 Authority: ${authorityWallet.publicKey.toString()}`);

  // Load the keeper keypair
  const keeperPath = path.join(process.cwd(), '.keeper-keypair.json');
  const keeperKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(keeperPath, 'utf8')))
  );

  console.log(`🤖 Keeper: ${keeperKeypair.publicKey.toString()}`);

  // Create client with keeper wallet (the one to be registered)
  const keeperWallet = new Wallet(keeperKeypair);
  const client = new Sol13Client(connection, keeperWallet);

  // Initialize the client
  await client.initialize();
  console.log(' Sol13Client initialized');

  try {
    console.log('📝 Calling registerKeeper with authority...');

    // Register the keeper using the authority wallet
    const signature = await client.registerKeeper(authorityWallet);

    console.log(' Keeper registered successfully!');
    console.log(`📄 Transaction: https://explorer.solana.com/tx/${signature}`);
    console.log(`🤖 Keeper: ${keeperKeypair.publicKey.toString()}`);

    // Calculate and display the keeper authority PDA
    const [keeperAuthorityPDA] = client.getKeeperAuthorityPDA(keeperKeypair.publicKey);
    console.log(`🔐 Keeper Authority PDA: ${keeperAuthorityPDA.toString()}`);

  } catch (error: any) {
    console.error('❌ Keeper registration failed:', error.message);
    if (error.logs) {
      console.error('📋 Transaction logs:', error.logs);
    }
    process.exit(1);
  }
}

registerKeeper().catch(console.error);