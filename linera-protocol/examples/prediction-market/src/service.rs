// Copyright (c) Zefchain Labs, Inc.
// SPDX-License-Identifier: Apache-2.0

#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;
mod math;

use std::sync::Arc;

use async_graphql::{EmptySubscription, Object, Request, Response, Schema};
use prediction_market::{encode_amount, PredictionMarketOperation};
use linera_sdk::{
    linera_base_types::WithServiceAbi,
    views::View,
    Service, ServiceRuntime,
};

use self::state::PredictionMarketState;
use self::math::calculate_price;

#[derive(Clone)]
pub struct PredictionMarketService {
    state: Arc<PredictionMarketState>,
    runtime: Arc<ServiceRuntime<Self>>,
}

linera_sdk::service!(PredictionMarketService);

impl WithServiceAbi for PredictionMarketService {
    type Abi = prediction_market::PredictionMarketAbi;
}

impl Service for PredictionMarketService {
    type Parameters = ();

    async fn new(runtime: ServiceRuntime<Self>) -> Self {
        let state = PredictionMarketState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        PredictionMarketService {
            state: Arc::new(state),
            runtime: Arc::new(runtime),
        }
    }

    async fn handle_query(&self, request: Request) -> Response {
        let schema = Schema::build(
            QueryRoot {
                state: self.state.clone(),
            },
            MutationRoot {
                runtime: self.runtime.clone(),
            },
            EmptySubscription,
        )
        .finish();
        schema.execute(request).await
    }
}

#[derive(Clone)]
struct QueryRoot {
    state: Arc<PredictionMarketState>,
}

#[Object]
impl QueryRoot {
    /// Get the current price for an outcome in a market
    async fn get_price(&self, market_id: u64, outcome: u32) -> async_graphql::Result<f64> {
        let market = self.state
            .markets
            .get(&market_id)
            .await
            .map_err(|e| async_graphql::Error::new(format!("Failed to get market: {}", e)))?
            .ok_or_else(|| async_graphql::Error::new("Market not found"))?;

        if outcome as usize >= market.shares.len() {
            return Err(async_graphql::Error::new("Invalid outcome index"));
        }

        calculate_price(&market.shares, market.b_current, outcome as usize)
            .map_err(|e| async_graphql::Error::new(format!("Failed to calculate price: {}", e)))
    }

    /// Get the full state of a market
    async fn get_market_state(&self, market_id: u64) -> async_graphql::Result<MarketStateResponse> {
        let market = self.state
            .markets
            .get(&market_id)
            .await
            .map_err(|e| async_graphql::Error::new(format!("Failed to get market: {}", e)))?
            .ok_or_else(|| async_graphql::Error::new("Market not found"))?;

        Ok(MarketStateResponse {
            question: market.question,
            outcomes: market.outcomes,
            creator: market.creator,
            status: format!("{:?}", market.status),
            b_initial: market.b_initial,
            b_current: market.b_current,
            shares: market.shares.clone(),
            liquidity_sensitivity: market.liquidity_sensitivity,
            initial_liquidity: market.initial_liquidity,
            total_collected: market.total_collected,
            fee_collected: market.fee_collected,
            fee_rate: market.fee_rate,
            winning_outcome: market.winning_outcome,
            resolved_at: market.resolved_at,
        })
    }

    /// Get all markets
    async fn get_all_markets(&self) -> async_graphql::Result<Vec<MarketSummary>> {
        let next_id = *self.state.next_market_id.get();
        let mut markets = Vec::new();
        
        // Iterate through all possible market IDs (1 to next_id - 1)
        for market_id in 1..next_id {
            if let Ok(Some(market)) = self.state.markets.get(&market_id).await {
                markets.push(MarketSummary {
                    market_id,
                    question: market.question.clone(),
                    status: format!("{:?}", market.status),
                    outcomes: market.outcomes.clone(),
                });
            }
        }
        
        Ok(markets)
    }

    /// Get user's shares in a market
    async fn get_user_shares(&self, market_id: u64, user: String) -> async_graphql::Result<UserSharesResponse> {
        let user_key = (market_id, user);
        let user_shares = self.state
            .user_shares
            .get(&user_key)
            .await
            .map_err(|e| async_graphql::Error::new(format!("Failed to get user shares: {}", e)))?
            .unwrap_or_default();

        Ok(UserSharesResponse {
            shares: user_shares.shares,
            total_spent: user_shares.total_spent,
        })
    }

    /// Calculate the payout for a user if the market is resolved
    async fn get_payout(&self, market_id: u64, user: String) -> async_graphql::Result<f64> {
        let market = self.state
            .markets
            .get(&market_id)
            .await
            .map_err(|e| async_graphql::Error::new(format!("Failed to get market: {}", e)))?
            .ok_or_else(|| async_graphql::Error::new("Market not found"))?;

        use self::state::MarketStatus;
        if market.status != MarketStatus::Resolved {
            return Err(async_graphql::Error::new("Market is not resolved"));
        }

        let winning_outcome = market.winning_outcome
            .ok_or_else(|| async_graphql::Error::new("Market resolved but no winning outcome set"))?;

        let user_key = (market_id, user);
        let user_shares = self.state
            .user_shares
            .get(&user_key)
            .await
            .map_err(|e| async_graphql::Error::new(format!("Failed to get user shares: {}", e)))?
            .unwrap_or_default();

        if winning_outcome as usize >= user_shares.shares.len() {
            return Err(async_graphql::Error::new("Invalid winning outcome"));
        }

        let user_winning_shares = user_shares.shares[winning_outcome as usize];
        
        if user_winning_shares <= 0.0 {
            return Ok(0.0);
        }

        // Calculate total winning shares
        let total_winning_shares: f64 = market.shares[winning_outcome as usize];
        
        if total_winning_shares <= 0.0 {
            return Ok(0.0);
        }

        // Payout is proportional to shares
        let total_pool = market.initial_liquidity + market.total_collected;
        let payout_per_share = total_pool / total_winning_shares;
        let user_payout = user_winning_shares * payout_per_share;

        Ok(user_payout)
    }
}

struct MutationRoot {
    runtime: Arc<ServiceRuntime<PredictionMarketService>>,
}

fn encode_field(value: f64, field: &str) -> async_graphql::Result<u64> {
    encode_amount(value)
        .map_err(|why| async_graphql::Error::new(format!("{field}: {why}")))
}

#[Object]
impl MutationRoot {
    /// Create a new market (schedules operation)
    #[allow(clippy::too_many_arguments)]
    async fn create_market(
        &self,
        question: String,
        outcomes: Vec<String>,
        initial_liquidity: f64,
        b_initial: f64,
        fee_rate: u8,
        liquidity_sensitivity: f64,
    ) -> async_graphql::Result<bool> {
        let initial_liquidity = encode_field(initial_liquidity, "initialLiquidity")?;
        let b_initial = encode_field(b_initial, "bInitial")?;
        let liquidity_sensitivity = encode_field(liquidity_sensitivity, "liquiditySensitivity")?;
        let operation = PredictionMarketOperation::CreateMarket {
            question,
            outcomes,
            initial_liquidity,
            b_initial,
            fee_rate,
            liquidity_sensitivity,
        };
        self.runtime.schedule_operation(&operation);
        Ok(true)
    }

    /// Buy shares in a market (schedules operation)
    async fn buy_shares(
        &self,
        market_id: u64,
        outcome: u32,
        quantity: f64,
    ) -> async_graphql::Result<bool> {
        let quantity = encode_field(quantity, "quantity")?;
        let operation = PredictionMarketOperation::BuyShares {
            market_id,
            outcome,
            quantity,
        };
        self.runtime.schedule_operation(&operation);
        Ok(true)
    }

    /// Resolve a market (schedules operation)
    async fn resolve_market(
        &self,
        market_id: u64,
        winning_outcome: u32,
    ) -> async_graphql::Result<bool> {
        let operation = PredictionMarketOperation::ResolveMarket {
            market_id,
            winning_outcome,
        };
        self.runtime.schedule_operation(&operation);
        Ok(true)
    }

    /// Claim payout (schedules operation)
    async fn claim_payout(&self, market_id: u64) -> async_graphql::Result<bool> {
        let operation = PredictionMarketOperation::ClaimPayout { market_id };
        self.runtime.schedule_operation(&operation);
        Ok(true)
    }
}

// GraphQL response types
#[derive(async_graphql::SimpleObject)]
struct MarketStateResponse {
    question: String,
    outcomes: Vec<String>,
    creator: String,
    status: String, // MarketStatus as string
    b_initial: f64,
    b_current: f64,
    shares: Vec<f64>,
    liquidity_sensitivity: f64,
    initial_liquidity: f64,
    total_collected: f64,
    fee_collected: f64,
    fee_rate: u8,
    winning_outcome: Option<u32>,
    resolved_at: Option<u64>,
}

#[derive(async_graphql::SimpleObject)]
struct MarketSummary {
    market_id: u64,
    question: String,
    status: String, // MarketStatus as string
    outcomes: Vec<String>,
}

#[derive(async_graphql::SimpleObject)]
struct UserSharesResponse {
    shares: Vec<f64>,
    total_spent: f64,
}

