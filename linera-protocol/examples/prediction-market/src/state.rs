// Copyright (c) Zefchain Labs, Inc.
// SPDX-License-Identifier: Apache-2.0

use linera_sdk::views::{linera_views, MapView, RegisterView, RootView, ViewStorageContext};
use serde::{Deserialize, Serialize};

/// Market status
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum MarketStatus {
    Open,
    Resolved,
    Closed,
}

/// Market state stored on-chain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketState {
    // Market information
    pub question: String,
    pub outcomes: Vec<String>,
    pub creator: String,
    pub status: MarketStatus,
    
    // LS-LMSR parameters
    pub b_initial: f64,
    pub b_current: f64,
    pub shares: Vec<f64>,
    pub liquidity_sensitivity: f64,
    
    // Economic tracking
    pub initial_liquidity: f64,
    pub total_collected: f64,
    pub fee_collected: f64,
    pub fee_rate: u8,
    
    // Resolution
    pub winning_outcome: Option<u32>,
    pub resolved_at: Option<u64>,
}

/// User's share holdings in a market
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UserShares {
    pub shares: Vec<f64>,  // Shares per outcome
    pub total_spent: f64,  // Total amount spent
}

/// The application state using Linera Views
#[derive(RootView)]
#[view(context = ViewStorageContext)]
pub struct PredictionMarketState {
    /// Markets indexed by market ID
    pub markets: MapView<u64, MarketState>,
    /// User shares indexed by (market_id, user_address)
    pub user_shares: MapView<(u64, String), UserShares>,
    /// Next market ID to assign
    pub next_market_id: RegisterView<u64>,
}
