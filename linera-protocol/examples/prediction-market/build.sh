#!/bin/bash

# Build script for Prediction Market
# Builds contract and service for release

set -e

echo "🔨 Building Prediction Market..."
echo ""

# Check if we're in the right directory
if [ ! -f "Cargo.toml" ]; then
    echo "❌ Error: Cargo.toml not found. Run this from the prediction-market directory."
    exit 1
fi

echo "📦 Building contract and service..."
cargo build --release --target wasm32-unknown-unknown

echo ""
echo "✅ Build complete!"
echo ""
echo "📁 Output files:"
echo "   Contract: target/wasm32-unknown-unknown/release/prediction_market_contract.wasm"
echo "   Service:  target/wasm32-unknown-unknown/release/prediction_market_service.wasm"
echo ""

# Check if files exist
if [ -f "target/wasm32-unknown-unknown/release/prediction_market_contract.wasm" ]; then
    CONTRACT_SIZE=$(du -h target/wasm32-unknown-unknown/release/prediction_market_contract.wasm | cut -f1)
    echo "   Contract size: $CONTRACT_SIZE"
fi

if [ -f "target/wasm32-unknown-unknown/release/prediction_market_service.wasm" ]; then
    SERVICE_SIZE=$(du -h target/wasm32-unknown-unknown/release/prediction_market_service.wasm | cut -f1)
    echo "   Service size:  $SERVICE_SIZE"
fi

echo ""
echo "🚀 Ready to deploy!"

