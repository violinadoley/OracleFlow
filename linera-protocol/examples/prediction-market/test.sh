#!/bin/bash

# Test script for Prediction Market
# Runs all tests and checks

set -e

echo "🧪 Running Prediction Market Tests..."
echo ""

# Check if we're in the right directory
if [ ! -f "Cargo.toml" ]; then
    echo "❌ Error: Cargo.toml not found. Run this from the prediction-market directory."
    exit 1
fi

echo "🔍 Checking compilation..."
cargo check

echo ""
echo "🧪 Running tests..."
cargo test --lib

echo ""
echo "🔍 Running clippy (linter)..."
cargo clippy || echo "⚠️  Some clippy warnings found (non-blocking)"

echo ""
echo "✅ All tests passed!"
echo ""

