#!/bin/bash

# Deployment script for Prediction Market
# This script automates the deployment process

set -e

echo "🚀 Prediction Market Deployment Script"
echo "========================================"
echo ""

# Check if Linera CLI is installed
if ! command -v linera &> /dev/null; then
    echo "❌ Error: Linera CLI not found!"
    echo ""
    echo "Please install Linera CLI first:"
    echo "  See: https://linera.dev/developers/getting_started.html"
    echo ""
    exit 1
fi

echo "✅ Linera CLI found: $(linera --version 2>/dev/null || echo 'version check failed')"
echo ""

# Check if we're in the right directory
if [ ! -f "Cargo.toml" ]; then
    echo "❌ Error: Cargo.toml not found. Run this from the prediction-market directory."
    exit 1
fi

# Step 1: Build
echo "📦 Step 1: Building contract and service..."
echo "-------------------------------------------"
cargo build --release --target wasm32-unknown-unknown

# In workspace setup, WASM files are in the workspace target directory
# Check both local and workspace target directories
CONTRACT_WASM_LOCAL="target/wasm32-unknown-unknown/release/prediction_market_contract.wasm"
SERVICE_WASM_LOCAL="target/wasm32-unknown-unknown/release/prediction_market_service.wasm"
CONTRACT_WASM_WORKSPACE="../target/wasm32-unknown-unknown/release/prediction_market_contract.wasm"
SERVICE_WASM_WORKSPACE="../target/wasm32-unknown-unknown/release/prediction_market_service.wasm"

# Determine which path exists
if [ -f "$CONTRACT_WASM_LOCAL" ]; then
    CONTRACT_WASM="$CONTRACT_WASM_LOCAL"
    SERVICE_WASM="$SERVICE_WASM_LOCAL"
elif [ -f "$CONTRACT_WASM_WORKSPACE" ]; then
    CONTRACT_WASM="$CONTRACT_WASM_WORKSPACE"
    SERVICE_WASM="$SERVICE_WASM_WORKSPACE"
else
    echo "❌ Error: WASM files not found after build!"
    echo "   Checked: $CONTRACT_WASM_LOCAL"
    echo "   Checked: $CONTRACT_WASM_WORKSPACE"
    exit 1
fi

if [ ! -f "$CONTRACT_WASM" ] || [ ! -f "$SERVICE_WASM" ]; then
    echo "❌ Error: WASM files not found after build!"
    exit 1
fi

CONTRACT_SIZE=$(du -h "$CONTRACT_WASM" | cut -f1)
SERVICE_SIZE=$(du -h "$SERVICE_WASM" | cut -f1)

echo "✅ Build complete!"
echo "   Contract: $CONTRACT_WASM ($CONTRACT_SIZE)"
echo "   Service:  $SERVICE_WASM ($SERVICE_SIZE)"
echo ""

# Step 2: Check network
echo "🌐 Step 2: Checking Linera network..."
echo "--------------------------------------"

# Check if network is already running
if curl -s http://localhost:13001 >/dev/null 2>&1; then
    echo "   Network is already running"
else
    echo "   Starting local network..."
    echo "   (This may take 10-20 seconds to fully start)"
    echo ""
    
    # Start network in background and wait for it to be ready
    linera net up > /tmp/linera_net.log 2>&1 &
    NET_PID=$!
    
    # Wait for network to be ready (check port 13001)
    echo -n "   Waiting for network to start"
    for i in {1..30}; do
        if curl -s http://localhost:13001 >/dev/null 2>&1; then
            echo ""
            echo "   ✅ Network is ready!"
            break
        fi
        echo -n "."
        sleep 1
    done
    echo ""
    
    # Check if network started successfully
    if ! curl -s http://localhost:13001 >/dev/null 2>&1; then
        echo "   ⚠️  Network may still be starting..."
        echo "   Waiting additional 10 seconds..."
        sleep 10
    fi
fi

echo "✅ Network ready"
echo ""

# Step 3: Publish and Create
echo "📤 Step 3: Publishing and creating application..."
echo "-------------------------------------------------"
echo ""
echo "   This command publishes your WASM files AND creates the application"
echo "   It may take 30-90 seconds (uploading WASM files to network)..."
echo "   Please be patient..."
echo ""

# publish-and-create does both publish and create in one step
# Add initialization argument (empty/null for our contract)
PUBLISH_OUTPUT=$(linera publish-and-create \
    "$CONTRACT_WASM" \
    "$SERVICE_WASM" \
    --json-argument "null" 2>&1)

echo "$PUBLISH_OUTPUT"
echo ""

# Extract Application ID from output - try multiple patterns
# Look for hex strings that are 64 characters (Application IDs)
APP_ID=$(echo "$PUBLISH_OUTPUT" | grep -oE "e[0-9a-f]{63}" | head -1)

# Also try 64-char hex without 'e' prefix
if [ -z "$APP_ID" ]; then
    APP_ID=$(echo "$PUBLISH_OUTPUT" | grep -oE "[0-9a-f]{64}" | head -1)
fi

# Try to extract from lines containing "application" or "id"
if [ -z "$APP_ID" ]; then
    APP_ID=$(echo "$PUBLISH_OUTPUT" | grep -iE "application|id" | grep -oE "[0-9a-f]{64}" | head -1)
fi

# Last resort: look for any long hex string
if [ -z "$APP_ID" ]; then
    APP_ID=$(echo "$PUBLISH_OUTPUT" | grep -oE "[0-9a-f]{50,}" | head -1)
fi

if [ -z "$APP_ID" ]; then
    echo "⚠️  Could not automatically extract Application ID from output"
    echo ""
    echo "   Please manually find the Application ID in the output above"
    echo "   It should be a long hex string (64 characters)"
    echo ""
    read -p "Enter Application ID manually (or press Enter to skip): " APP_ID
fi

if [ -n "$APP_ID" ]; then
    echo ""
    echo "✅ Application published and created!"
    echo "   Application ID: $APP_ID"
    echo ""
    
    # Save Application ID
    echo "$APP_ID" > .application_id
    echo "✅ Application ID saved to .application_id"
    echo ""
    
    # Summary
    echo "🎉 Deployment Complete!"
    echo "======================"
    echo ""
    echo "Application ID: $APP_ID"
    echo ""
    echo "Next steps:"
    echo "  1. Test creating a market:"
    echo "     linera service-query $APP_ID 'mutation { createMarket(question: \"Test\", outcomes: [\"Yes\",\"No\"], initialLiquidity: 1000.0, bInitial: 100.0, feeRate: 2, liquiditySensitivity: 0.5) }'"
    echo ""
    echo "  2. Query all markets:"
    echo "     linera service-query $APP_ID 'query { getAllMarkets { marketId question } }'"
    echo ""
    echo "  3. See QUICK_REFERENCE.md for full API"
    echo ""
else
    echo "⚠️  Could not extract Application ID"
    echo "   Check the output above for the Application ID"
    echo "   The application may still have been created successfully"
fi

echo ""
echo "✅ Deployment script complete!"

