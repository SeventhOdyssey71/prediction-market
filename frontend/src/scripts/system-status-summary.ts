#!/usr/bin/env node

import { Connection } from '@solana/web3.js';
import { createSol13Client } from '../lib/sol13-client';

async function systemStatusSummary() {
  console.log('🔍 SOL13 System Status Summary\n');
  console.log('═'.repeat(50) + '\n');

  const results = {
    rpc: '❌',
    client: '❌',
    markets: '❌',
    pyth: '❌',
    keeper: '❌'
  };

  try {
    // 1. Test RPC Health
    console.log('1️⃣  RPC Connection Health...');
    const connection = new Connection('https://solana.drpc.org', 'confirmed');
    const rpcVersion = await connection.getVersion();
    console.log(`    Connected to Solana ${rpcVersion['solana-core']}`);
    results.rpc = '✅';

    // 2. Test Sol13 Client
    console.log('\n2️⃣  Sol13 Client Initialization...');
    const client = await createSol13Client();
    console.log('    Sol13 Client ready');
    results.client = '✅';

    // 3. Check Markets
    console.log('\n3️⃣  Market System...');
    const markets = await client.getAllMarkets();
    const currentTime = Math.floor(Date.now() / 1000);
    const activeMarkets = markets.filter(m => m.state === 'Open' && currentTime < m.endTs);
    const expiredMarkets = markets.filter(m => m.state === 'Open' && currentTime >= m.endTs);

    console.log(`   📊 Total Markets: ${markets.length}`);
    console.log(`   🟢 Active: ${activeMarkets.length}`);
    console.log(`   ⚪ Pending Resolution: ${expiredMarkets.length}`);

    if (markets.length > 0) {
      results.markets = '✅';
      console.log('    Market system operational');
    } else {
      console.log('   ⚠️  No markets found');
    }

    // 4. Test Pyth Network
    console.log('\n4️⃣  Pyth Network Integration...');
    const pythSymbols = ['SOL/USD', 'BTC/USD', 'ETH/USD'];
    let pythWorking = 0;

    for (const symbol of pythSymbols) {
      try {
        const priceData = await client.fetchRealTimePrice(symbol as any);
        if (priceData) {
          const formattedPrice = priceData.price * Math.pow(10, priceData.expo);
          console.log(`   📈 ${symbol}: $${formattedPrice.toFixed(4)}`);
          pythWorking++;
        }
      } catch (error) {
        console.log(`   ❌ ${symbol}: Failed`);
      }
    }

    if (pythWorking === pythSymbols.length) {
      results.pyth = '✅';
      console.log('    Pyth integration working');
    } else {
      console.log(`   ⚠️  Only ${pythWorking}/${pythSymbols.length} price feeds working`);
    }

    // 5. Check if keeper is needed
    console.log('\n5️⃣  Market Creation Status...');
    const needsMarkets = activeMarkets.length < 3; // Should have SOL, BTC, ETH markets
    if (needsMarkets) {
      console.log('   ⚠️  Missing active markets - keeper needed');
      console.log('   💡 Run: npm run keeper:simple');
      results.keeper = '⚠️';
    } else {
      console.log('    All markets available');
      results.keeper = '✅';
    }

  } catch (error: any) {
    console.error(`\n❌ System check failed: ${error?.message || error}`);
  }

  // Final Summary
  console.log('\n' + '═'.repeat(50));
  console.log('📋 SYSTEM HEALTH SUMMARY');
  console.log('═'.repeat(50));
  console.log(`RPC Connection:     ${results.rpc}`);
  console.log(`Sol13 Client:       ${results.client}`);
  console.log(`Market System:      ${results.markets}`);
  console.log(`Pyth Integration:   ${results.pyth}`);
  console.log(`Market Availability: ${results.keeper}`);

  const allGreen = Object.values(results).every(status => status === '✅');
  console.log('\n🎯 Overall Status:', allGreen ? '🟢 HEALTHY' : '🟡 NEEDS ATTENTION');

  if (!allGreen) {
    console.log('\n🔧 Quick Fixes:');
    if (results.keeper === '⚠️') {
      console.log('   • Run keeper: npm run keeper:simple');
    }
    if (results.markets === '❌') {
      console.log('   • Check program deployment');
    }
    if (results.pyth === '❌') {
      console.log('   • Verify Pyth Network connectivity');
    }
  }

  console.log('');
}

systemStatusSummary();