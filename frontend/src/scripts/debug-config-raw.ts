import { Connection, PublicKey } from '@solana/web3.js';
import { Sol13Client } from '../lib/sol13-client';

async function debugConfigRaw() {
  console.log('🔍 Debugging Config Account Raw Data...');

  // Connect to mainnet
  const connection = new Connection('https://solana.drpc.org', 'confirmed');

  // Create client
  const client = new Sol13Client(connection);

  try {
    // Get config PDA
    const [configPDA, configBump] = client.getConfigPDA();
    console.log(`📍 Config PDA: ${configPDA.toString()}`);
    console.log(`📍 Config Bump: ${configBump}`);

    // Get raw account data
    const accountInfo = await connection.getAccountInfo(configPDA);
    if (!accountInfo) {
      console.log('❌ Config account does not exist!');
      return;
    }

    console.log(` Config account exists`);
    console.log(`📊 Account data length: ${accountInfo.data.length} bytes`);
    console.log(`🏦 Account owner: ${accountInfo.owner.toString()}`);

    // Print raw data in hex
    console.log(`🔢 Raw data (hex): ${accountInfo.data.toString('hex')}`);

    // Print raw data as bytes
    console.log(`🔢 Raw data (bytes): [${Array.from(accountInfo.data).join(', ')}]`);

    // Try to manually decode the first few bytes
    if (accountInfo.data.length >= 8) {
      const discriminator = accountInfo.data.subarray(0, 8);
      console.log(`🏷️  Discriminator: [${Array.from(discriminator).join(', ')}]`);
    }

    // Try to read fields manually
    if (accountInfo.data.length > 8) {
      try {
        let offset = 8; // Skip discriminator

        // Try to read authority (32 bytes)
        if (offset + 32 <= accountInfo.data.length) {
          const authorityBytes = accountInfo.data.subarray(offset, offset + 32);
          const authority = new PublicKey(authorityBytes);
          console.log(`👤 Authority: ${authority.toString()}`);
          offset += 32;
        }

        // Try to read fee_bps (2 bytes)
        if (offset + 2 <= accountInfo.data.length) {
          const feeBps = accountInfo.data.readUInt16LE(offset);
          console.log(`💰 Fee BPS: ${feeBps}`);
          offset += 2;
        }

        // Continue reading other fields...
        console.log(`📍 Remaining bytes: ${accountInfo.data.length - offset}`);

      } catch (parseError) {
        console.error('❌ Manual parsing failed:', parseError);
      }
    }

  } catch (error: any) {
    console.error('❌ Debug failed:', error);
  }
}

debugConfigRaw().catch(console.error);