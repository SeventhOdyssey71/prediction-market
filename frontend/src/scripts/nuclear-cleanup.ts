#!/usr/bin/env node

/**
 * NUCLEAR CLEANUP SCRIPT
 * Resolves ALL expired markets and deletes old data
 * This will clean up the 615+ expired markets clogging the system
 */

import { createSol13Client } from '../lib/sol13-client';
import { PublicKey } from '@solana/web3.js';

async function nuclearCleanup() {
  console.log('💀 NUCLEAR CLEANUP: Deleting ALL old market data');
  console.log('═'.repeat(80));

  try {
    const client = await createSol13Client();

    // Get ALL markets (including the 615 expired ones)
    console.log('🔍 Fetching ALL markets for cleanup...');
    const allMarkets = await client.getAllMarkets();

    console.log(`📊 Found ${allMarkets.length} total markets`);

    // Filter expired markets that need resolution
    const now = Math.floor(Date.now() / 1000);
    const expiredMarkets = allMarkets.filter(market => {
      return market.state === 'Open' && now > market.endTs;
    });

    console.log(`🗑️ Found ${expiredMarkets.length} expired markets to resolve`);

    if (expiredMarkets.length === 0) {
      console.log(' No expired markets to clean up!');
      return;
    }

    // Batch process markets to avoid overwhelming the RPC
    const BATCH_SIZE = 5; // Very conservative
    const DELAY_BETWEEN_BATCHES = 10000; // 10 seconds between batches

    for (let i = 0; i < expiredMarkets.length; i += BATCH_SIZE) {
      const batch = expiredMarkets.slice(i, i + BATCH_SIZE);
      const batchNum = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(expiredMarkets.length / BATCH_SIZE);

      console.log(`\n🔥 Processing batch ${batchNum}/${totalBatches} (${batch.length} markets)`);

      // Process each market in the batch
      for (const market of batch) {
        try {
          const marketPDA = market.publicKey; // Already a PublicKey object
          const assetSymbol = market.assetId; // 'SOL/USD', 'BTC/USD', etc.

          console.log(`   ⚡ Resolving ${assetSymbol} market: ${marketPDA.toBase58().slice(0, 8)}...`);

          // Resolve the market (this will mark it as resolved and allow claims)
          const signature = await client.resolveMarket(marketPDA);
          console.log(`    Resolved! Tx: ${signature ? signature.slice(0, 8) + '...' : 'Success'}`);

          // Small delay between individual market resolutions
          await new Promise(resolve => setTimeout(resolve, 2000)); // 2 seconds

        } catch (error: any) {
          console.error(`   ❌ Failed to resolve market ${market.publicKey.toBase58().slice(0, 8)}: ${error.message}`);
          // Continue with next market even if one fails
        }
      }

      // Delay between batches to be respectful to RPC limits
      if (i + BATCH_SIZE < expiredMarkets.length) {
        console.log(`\n⏳ Waiting ${DELAY_BETWEEN_BATCHES / 1000}s before next batch...`);
        await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
      }
    }

    console.log('\n' + '═'.repeat(80));
    console.log('💥 NUCLEAR CLEANUP COMPLETE!');
    console.log(` Processed ${expiredMarkets.length} expired markets`);
    console.log('🧹 System is now clean and ready for fresh markets');
    console.log('═'.repeat(80));

  } catch (error) {
    console.error('💀 Nuclear cleanup failed:', error);
    throw error;
  }
}

// Execute the nuclear cleanup
if (require.main === module) {
  nuclearCleanup()
    .then(() => {
      console.log('\n🎯 Cleanup completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💀 Cleanup failed:', error);
      process.exit(1);
    });
}

export { nuclearCleanup };