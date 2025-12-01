# Prediction Market - LS-LMSR Implementation

A decentralized prediction market built on Linera using the Liquidity-Sensitive Logarithmic Market Scoring Rule (LS-LMSR).

## Features

- ✅ **LS-LMSR Pricing**: Dynamic liquidity-sensitive market making
- ✅ **Market Creation**: Create markets with custom questions and outcomes
- ✅ **Share Trading**: Buy shares with automatic price updates
- ✅ **Market Resolution**: Settle markets with winning outcomes
- ✅ **Payout System**: Proportional payouts based on shares
- ✅ **GraphQL API**: Complete query and mutation interface

## Quick Start

### Build

```bash
# Build for release
./build.sh

# Or manually
cargo build --release --target wasm32-unknown-unknown
```

### Test

```bash
# Run tests
./test.sh

# Or manually
cargo test
```

### Deploy

See [DEPLOYMENT_GUIDE.md](../../../Linera/DEPLOYMENT_GUIDE.md) for detailed deployment instructions.

## Project Structure

```
src/
├── lib.rs       - ABI definitions
├── contract.rs  - Contract implementation
├── service.rs   - Service layer (GraphQL)
├── state.rs     - State structures
└── math.rs      - LS-LMSR math functions
```

## API Reference

See [QUICK_REFERENCE.md](../../../Linera/QUICK_REFERENCE.md) for complete API documentation.

### Queries

- `getPrice(marketId, outcome)` - Get current price
- `getMarketState(marketId)` - Get market information
- `getAllMarkets()` - List all markets
- `getUserShares(marketId, user)` - Get user holdings
- `getPayout(marketId, user)` - Calculate payout

### Mutations

- `createMarket(...)` - Create new market
- `buyShares(marketId, outcome, quantity)` - Buy shares
- `resolveMarket(marketId, winningOutcome)` - Resolve market
- `claimPayout(marketId)` - Claim winnings

## LS-LMSR Parameters

- **bInitial**: Initial liquidity parameter (recommended: 50-200)
- **liquiditySensitivity**: Sensitivity factor (recommended: 0.1-1.0)
- **feeRate**: Trading fee percentage (recommended: 1-5)
- **initialLiquidity**: Creator's deposit (recommended: 500-5000)

## Documentation

Full documentation is available in `~/Desktop/vio_projects/Linera/`:

- `DEPLOYMENT_GUIDE.md` - Deployment instructions
- `QUICK_REFERENCE.md` - API reference
- `FINAL_PROJECT_STATUS.md` - Complete status
- `CURRENT_STATE_REVIEW.md` - Technical details

## License

Apache-2.0

