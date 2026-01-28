# SOL13 Prediction Markets - Deployment Information

## Deployment Status: LIVE ON DEVNET

### Smart Contract
- **Program ID**: `BZjUFrc6p74Yu4H8fxa5uWEyHbfCgymq8JvTuiQQaHp5`
- **Network**: Solana Devnet
- **Status**: Deployed and Initialized 
- **Explorer**: https://explorer.solana.com/address/BZjUFrc6p74Yu4H8fxa5uWEyHbfCgymq8JvTuiQQaHp5?cluster=devnet

### Configuration
- **Config Account**: `BKcu9NHYc74DDa6DrLQq8Y34AZmAnoyQim1ZLYU6cWnL`
- **Authority**: `2qWKfmpRNLJSJiuvj8igJ5Ry7xw3JUcGYi2JrxdKGq7j`
- **Fee**: 1% (100 BPS)
- **Min Bet**: 0.01 SOL
- **Referral Share**: 25% of fees

### Frontend Application
- **Status**: Production Ready 
- **Framework**: Next.js 15.1.3
- **Local Dev**: `npm run dev` → http://localhost:3000
- **Network**: Connected to Solana Devnet

### Keeper Service
- **Status**: Functional with Authority Registration 
- **Auto-Creation**: SOL/USD, BTC/USD, ETH/USD markets
- **Registration**: Requires platform authority approval
- **Keeper Wallet**: `ETGKaBRzQ953hLdXHz29rXCUMkHm3B7UmgTv4euBmJFo`

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Development Environment
```bash
npm run dev
```

### 3. Initialize New Environment (if needed)
```bash
# Initialize program config
npx tsx src/scripts/initialize-program.ts

# Register keeper (requires authority wallet)
npx tsx src/scripts/register-keeper.ts
```

## 🔧 Architecture

### Smart Contract Features
-  Prediction market creation and management
-  SOL betting with automatic payouts
-  Keeper-driven market automation
-  Treasury management
-  Fee collection and distribution

### Frontend Features
-  Real-time price charts (Pyth Network)
-  Market betting interface
-  Wallet integration (Phantom, Solflare)
-  Transaction history
-  Responsive design

### Keeper Service Features
-  Automatic market creation
-  Market resolution (manual trigger)
-  Multi-asset support (SOL, BTC, ETH)
-  RPC optimization and parallel requests

## Security

### Access Control
- **Config Authority**: Required for keeper registration
- **Market Creation**: Authorized keepers only
- **Betting**: Open to all users
- **Resolution**: Authorized keepers only

### Best Practices
- Private keys never stored in code
- Sensitive files excluded via .gitignore
- Transaction simulation before execution
- Comprehensive error handling

## Testing

### Available Scripts
```bash
# Test basic functionality
npx tsx src/scripts/simple-test-market.ts

# Debug configuration
npx tsx src/scripts/debug-config.ts

# Check system status
npm run system:status

# Nuclear cleanup (development only)
npm run nuclear:cleanup
```

## Usage

### For Users
1. Connect wallet (Phantom/Solflare recommended)
2. Select a market (SOL/USD, BTC/USD, ETH/USD)
3. Choose prediction (UP/DOWN)
4. Enter bet amount (minimum 0.01 SOL)
5. Confirm transaction

### For Developers
1. Clone repository
2. Install dependencies: `npm install`
3. Start development: `npm run dev`
4. View at: http://localhost:3000

### For Operators
1. Use authority wallet for keeper registration
2. Monitor keeper service for automatic market creation
3. Manually trigger market resolution when needed

## Platform Status: PRODUCTION READY

All major deployment and integration issues have been resolved:
-  Smart contract compilation and deployment
-  Program initialization and configuration
-  Frontend integration and wallet connectivity
-  Keeper service automation
-  Error handling and user experience
-  Security best practices implementation
