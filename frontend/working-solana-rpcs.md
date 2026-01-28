# FREE Working Solana RPC Endpoints
*Tested and verified: January 13, 2026*

## 🟢 DEVNET Endpoints (2 Working)

### #1 OnFinality Devnet ⚡ **FASTEST**
- **URL:** `https://solana-devnet.api.onfinality.io/public`
- **Speed:** 925ms
- **Version:** Solana 3.1.5
- **Status:**  Working
- **Provider:** OnFinality

### #2 Solana Foundation Devnet
- **URL:** `https://api.devnet.solana.com`
- **Speed:** 1140ms
- **Version:** Solana 3.0.13
- **Status:**  Working
- **Provider:** Solana Foundation (Official)

---

## 🟢 MAINNET Endpoints (7 Working)

### #1 dRPC Mainnet ⚡ **FASTEST**
- **URL:** `https://solana.drpc.org`
- **Speed:** 591ms
- **Version:** Solana 3.0.12
- **Status:**  Working
- **Provider:** dRPC (Decentralized RPC)

### #2 Allnodes Mainnet
- **URL:** `https://solana-rpc.publicnode.com`
- **Speed:** 694ms
- **Version:** Solana 3.0.12
- **Status:**  Working
- **Provider:** Allnodes

### #3 LeoRPC Mainnet
- **URL:** `https://solana.leorpc.com/?api_key=FREE`
- **Speed:** 777ms
- **Version:** Solana 3.0.12
- **Status:**  Working
- **Provider:** LeoRPC

### #4 GenesysGo Mainnet
- **URL:** `https://api.mainnet.solana.com`
- **Speed:** 802ms
- **Version:** Solana 3.0.13
- **Status:**  Working
- **Provider:** GenesysGo

### #5 Solana Foundation Mainnet
- **URL:** `https://api.mainnet-beta.solana.com`
- **Speed:** 817ms
- **Version:** Solana 3.0.13
- **Status:**  Working
- **Provider:** Solana Foundation (Official)

### #6 Pocket Network Mainnet
- **URL:** `https://solana.api.pocket.network/`
- **Speed:** 853ms
- **Version:** Solana 3.0.10
- **Status:**  Working
- **Provider:** Pocket Network

### #7 Solana Vibe Station
- **URL:** `https://public.rpc.solanavibestation.com/`
- **Speed:** 884ms
- **Version:** Solana 3.0.6
- **Status:**  Working
- **Provider:** Solana Vibe Station

---

## 🔴 FAILED Endpoints (10 Failed)

### Rate Limited / Forbidden
- ❌ **Ankr Mainnet** - `https://rpc.ankr.com/solana` (403 Forbidden - API key required)
- ❌ **Ankr Devnet** - `https://rpc.ankr.com/solana_devnet` (Invalid response format)
- ❌ **Syndica** - `https://api.mainnet.rpcpool.com` (403 Forbidden - Access forbidden)

### Timeout / Connection Failed
- ❌ **BlockEden.xyz** - `https://api.blockeden.xyz/solana/KeCh6p22EX5AeRHxMSmc` (Timeout)
- ❌ **OnFinality Mainnet** - `https://solana.api.onfinality.io/public` (Timeout)
- ❌ **Project Serum** - `https://solana-api.projectserum.com` (Timeout)
- ❌ **Solana Alternative Devnet** - `https://devnet.genesysgo.net` (Timeout)
- ❌ **Triton One** - `https://solana-api.tt-prod.net` (Connection failed)
- ❌ **Lavender.Five** - `https://solana.lavenderfive.com/` (Connection failed)

### Bad Request
- ❌ **bloXroute Labs** - `https://sol-protect.rpc.blxrbdn.com/` (400 Bad Request)

---

## 📊 Quick Stats
- **Total Tested:** 20 endpoints
- **Working:** 10 endpoints (50% success rate)
- **Mainnet Working:** 7 endpoints
- **Devnet Working:** 2 endpoints
- **Testnet Working:** 1 endpoint

---

## 🚀 Ready-to-Use Code Examples

### JavaScript/TypeScript
```typescript
// RECOMMENDED ENDPOINTS
const DEVNET_RPC = 'https://solana-devnet.api.onfinality.io/public';
const MAINNET_RPC = 'https://solana.drpc.org';

// With @solana/web3.js
import { Connection } from '@solana/web3.js';

const devnetConnection = new Connection(DEVNET_RPC, 'confirmed');
const mainnetConnection = new Connection(MAINNET_RPC, 'confirmed');
```

### Environment Variables (.env)
```bash
# Fastest endpoints
NEXT_PUBLIC_SOLANA_DEVNET_RPC=https://solana-devnet.api.onfinality.io/public
NEXT_PUBLIC_SOLANA_MAINNET_RPC=https://solana.drpc.org

# Backup endpoints
SOLANA_DEVNET_BACKUP=https://api.devnet.solana.com
SOLANA_MAINNET_BACKUP=https://solana-rpc.publicnode.com
```

### Fallback Array
```typescript
const DEVNET_RPCS = [
  'https://solana-devnet.api.onfinality.io/public', // Primary
  'https://api.devnet.solana.com'  // Backup
];

const MAINNET_RPCS = [
  'https://solana.drpc.org',                        // Primary
  'https://solana-rpc.publicnode.com',              // Backup 1
  'https://solana.leorpc.com/?api_key=FREE',        // Backup 2
  'https://api.mainnet.solana.com',                 // Backup 3
  'https://api.mainnet-beta.solana.com'             // Backup 4
];
```

---

## 🔄 Rate Limiting Notes

Most free RPC endpoints have rate limits:
- **Solana Foundation:** ~100 requests per 10 seconds per IP
- **dRPC:** Free tier with limits, premium available
- **OnFinality:** Free tier available
- **Others:** Vary by provider

For production apps, consider:
1. Implementing RPC rotation/fallback
2. Caching responses where possible
3. Using paid RPC services for higher limits

---

## ⚡ Performance Rankings

### By Speed (Response Time)
1. 🥇 **dRPC Mainnet** - 591ms
2. 🥈 **Allnodes Mainnet** - 694ms
3. 🥉 **LeoRPC Mainnet** - 777ms
4. **GenesysGo** - 802ms
5. **Solana Foundation Mainnet** - 817ms
6. **Pocket Network** - 853ms
7. **Solana Vibe Station** - 884ms
8. **OnFinality Devnet** - 925ms
9. **Solana Foundation Devnet** - 1140ms

---

*Last updated: January 13, 2026*
*Run `npm run test:rpc` to re-test all endpoints*