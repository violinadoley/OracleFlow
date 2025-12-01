// Copyright (c) Zefchain Labs, Inc.
// SPDX-License-Identifier: Apache-2.0

/*! ABI of the Prediction Market Application */

#![cfg_attr(target_arch = "wasm32", no_main)]

pub mod contract;
pub mod math;
pub mod state;

use async_graphql::{Request, Response};
use linera_sdk::linera_base_types::{ContractAbi, ServiceAbi};
use serde::{Deserialize, Serialize};

pub struct PredictionMarketAbi;

/// Number of decimal places we preserve when sending floats through operations.
pub const FIXED_POINT_DECIMALS: u32 = 6;
/// Scaling factor (10^FIXED_POINT_DECIMALS) for encoding f64 values as integers.
pub const FIXED_POINT_SCALE: u64 = 1_000_000;

/// Encode a non-negative floating-point value into a fixed-point u64 representation.
pub fn encode_amount(value: f64) -> Result<u64, &'static str> {
    if !value.is_finite() {
        return Err("value must be finite");
    }
    if value < 0.0 {
        return Err("value must be non-negative");
    }
    let scaled = (value * FIXED_POINT_SCALE as f64).round();
    if scaled > u64::MAX as f64 {
        return Err("value too large");
    }
    Ok(scaled as u64)
}

/// Decode a fixed-point u64 amount back into an f64.
pub fn decode_amount(value: u64) -> f64 {
    value as f64 / FIXED_POINT_SCALE as f64
}

/// Contract operations
#[derive(Debug, Clone, Deserialize, Serialize)]
pub enum PredictionMarketOperation {
    CreateMarket {
        question: String,
        outcomes: Vec<String>,
        initial_liquidity: u64,
        b_initial: u64,
        fee_rate: u8,
        liquidity_sensitivity: u64,
    },
    BuyShares {
        market_id: u64,
        outcome: u32,
        quantity: u64,
    },
    ResolveMarket {
        market_id: u64,
        winning_outcome: u32,
    },
    ClaimPayout {
        market_id: u64,
    },
}

/// Query requests
#[derive(Debug, Clone, Deserialize, Serialize)]
pub enum PredictionMarketQuery {
    GetPrice {
        market_id: u64,
        outcome: u32,
    },
    GetMarketState {
        market_id: u64,
    },
    GetAllMarkets,
    GetUserShares {
        market_id: u64,
        user: String,
    },
    GetPayout {
        market_id: u64,
        user: String,
    },
}

impl ContractAbi for PredictionMarketAbi {
    type Operation = PredictionMarketOperation;
    type Response = ();
}

impl ServiceAbi for PredictionMarketAbi {
    type Query = Request;
    type QueryResponse = Response;
}
