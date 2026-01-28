import { Connection, PublicKey } from '@solana/web3.js';
import { Sol13Client } from '../lib/sol13-client';

async function debugConfig() {
  console.log('🔍 Debugging Config Account...');

  // Connect to mainnet
  const connection = new Connection('https://solana.drpc.org', 'confirmed');

  // Create client
  const client = new Sol13Client(connection);
  await client.initialize();

  try {
    // Get config PDA
    const [configPDA, configBump] = client.getConfigPDA();
    console.log(`📍 Config PDA: ${configPDA.toString()}`);
    console.log(`📍 Config Bump: ${configBump}`);

    // Check if account exists
    const accountInfo = await connection.getAccountInfo(configPDA);
    if (!accountInfo) {
      console.log('❌ Config account does not exist!');
      return;
    }

    console.log(` Config account exists`);
    console.log(`📊 Account data length: ${accountInfo.data.length} bytes`);
    console.log(`🏦 Account owner: ${accountInfo.owner.toString()}`);

    // Try to fetch and decode the account using Anchor
    if (client.program) {
      try {
        const configAccount = await (client.program as any).account.globalConfig.fetch(configPDA);
        console.log(' Config account decoded successfully:');
        console.log(`   Authority: ${configAccount.authority.toString()}`);
        console.log(`   Fee BPS: ${configAccount.feeBps}`);
        console.log(`   Min Bet: ${configAccount.minBetLamports.toString()}`);
        console.log(`   Bump: ${configAccount.bump}`);
        console.log(`   Paused: ${configAccount.paused}`);
      } catch (fetchError) {
        console.error('❌ Failed to decode config account:', fetchError);
      }
    }

  } catch (error: any) {
    console.error('❌ Debug failed:', error);
  }
}

debugConfig().catch(console.error);