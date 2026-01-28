import { Connection, PublicKey, Keypair, SystemProgram } from '@solana/web3.js';
import { AnchorProvider, Wallet } from '@coral-xyz/anchor';
import { Sol13Client } from '../lib/sol13-client';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function registerAdminKeeper() {
  console.log('🔑 Registering Admin Keeper...');

  // Connect to mainnet
  const connection = new Connection('https://solana.drpc.org', 'confirmed');

  // Load admin wallet from environment
  const adminPrivateKey = process.env.ADMIN_PRIVATE_KEY;
  if (!adminPrivateKey) {
    throw new Error('ADMIN_PRIVATE_KEY environment variable is required');
  }

  const privateKeyArray = JSON.parse(adminPrivateKey);
  const adminKeypair = Keypair.fromSecretKey(new Uint8Array(privateKeyArray));
  const wallet = new Wallet(adminKeypair);

  console.log(`📝 Admin Authority: ${wallet.publicKey.toString()}`);

  // Create client
  const client = new Sol13Client(connection, wallet);
  await client.initialize();

  try {
    console.log('🔧 Registering admin wallet as keeper...');

    // Get required PDAs
    const [configPDA] = client.getConfigPDA();
    const [keeperAuthorityPDA] = client.getKeeperAuthorityPDA(wallet.publicKey);

    console.log(`📋 Config PDA: ${configPDA.toString()}`);
    console.log(`🔑 Keeper Authority PDA: ${keeperAuthorityPDA.toString()}`);

    // Check if keeper is already registered
    try {
      const keeperAccount = await client.getConnection().getAccountInfo(keeperAuthorityPDA);
      if (keeperAccount) {
        console.log(' Keeper already registered!');
        return;
      }
    } catch (error) {
      console.log('🆕 Keeper not yet registered, proceeding...');
    }

    // Direct registration using the program
    const tx = await (client.program! as any).methods
      .registerKeeper()
      .accounts({
        config: configPDA,
        keeperAuthority: keeperAuthorityPDA,
        keeper: wallet.publicKey,
        authority: wallet.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .transaction();

    const signature = await client.executeTransaction(tx);
    console.log(' Keeper registered successfully!');
    console.log(`📄 Transaction: https://explorer.solana.com/tx/${signature}?cluster=devnet`);

  } catch (error: any) {
    console.error('❌ Registration failed:', error.message);
    if (error.logs) {
      console.error('📋 Transaction logs:', error.logs);
    }
    process.exit(1);
  }
}

registerAdminKeeper().catch(console.error);