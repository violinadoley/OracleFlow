// Copyright (c) Zefchain Labs, Inc.
// SPDX-License-Identifier: Apache-2.0

#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;
mod math;

use prediction_market::{decode_amount, PredictionMarketAbi, PredictionMarketOperation};
use math::{calculate_b_dynamic, calculate_cost_to_buy};
use state::{MarketState, MarketStatus, PredictionMarketState, UserShares};
use linera_sdk::{
    linera_base_types::WithContractAbi,
    views::{RootView, View},
    Contract, ContractRuntime,
};
use anyhow::{Result, bail};

pub struct PredictionMarketContract {
    state: PredictionMarketState,
    runtime: ContractRuntime<Self>,
}

linera_sdk::contract!(PredictionMarketContract);

impl WithContractAbi for PredictionMarketContract {
    type Abi = PredictionMarketAbi;
}

impl Contract for PredictionMarketContract {
    type Message = ();
    type InstantiationArgument = ();
    type Parameters = ();
    type EventValue = ();

    async fn load(runtime: ContractRuntime<Self>) -> Self {
        let state = PredictionMarketState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        PredictionMarketContract { state, runtime }
    }

    async fn instantiate(&mut self, _argument: ()) {
        // Validate that the application parameters were configured correctly.
        self.runtime.application_parameters();
        
        // Initialize next_market_id if not set
        if self.state.next_market_id.get() == &0 {
            self.state.next_market_id.set(1);
        }
    }

    async fn execute_operation(&mut self, operation: PredictionMarketOperation) {
        match operation {
            PredictionMarketOperation::CreateMarket {
                question,
                outcomes,
                initial_liquidity,
                b_initial,
                fee_rate,
                liquidity_sensitivity,
            } => {
                self.create_market(
                    question,
                    outcomes,
                    initial_liquidity,
                    b_initial,
                    fee_rate,
                    liquidity_sensitivity,
                ).await.expect("Failed to create market");
            }
            PredictionMarketOperation::BuyShares {
                market_id,
                outcome,
                quantity,
            } => {
                self.buy_shares(market_id, outcome, quantity)
                    .await
                    .expect("Failed to buy shares");
            }
            PredictionMarketOperation::ResolveMarket {
                market_id,
                winning_outcome,
            } => {
                self.resolve_market(market_id, winning_outcome)
                    .await
                    .expect("Failed to resolve market");
            }
            PredictionMarketOperation::ClaimPayout { market_id } => {
                self.claim_payout(market_id)
                    .await
                    .expect("Failed to claim payout");
            }
        }
    }

    async fn execute_message(&mut self, _message: ()) {
        // Prediction market doesn't support cross-chain messages yet
    }

    async fn store(mut self) {
        self.state.save().await.expect("Failed to save state");
    }
}

impl PredictionMarketContract {
    /// Get current user address from runtime
    fn get_user_address(&self) -> String {
        // TODO: Get actual user address from runtime
        // For now, return placeholder based on application_id
        format!("user_placeholder")
    }

    /// Create a new market
    async fn create_market(
        &mut self,
        question: String,
        outcomes: Vec<String>,
        initial_liquidity: u64,
        b_initial: u64,
        fee_rate: u8,
        liquidity_sensitivity: u64,
    ) -> Result<()> {
        let initial_liquidity = decode_amount(initial_liquidity);
        let b_initial = decode_amount(b_initial);
        let liquidity_sensitivity = decode_amount(liquidity_sensitivity);
        if outcomes.is_empty() {
            bail!("Must have at least one outcome");
        }
        if outcomes.len() > 50 {
            bail!("Maximum 50 outcomes allowed");
        }
        if initial_liquidity < 10.0 {
            bail!("Minimum initial liquidity is 10.0");
        }
        if b_initial < 1.0 {
            bail!("Minimum b_initial is 1.0");
        }

        let market_id = *self.state.next_market_id.get();
        self.state.next_market_id.set(market_id + 1);

        let creator = self.get_user_address();
        
        // TODO: Transfer initial liquidity from creator to contract
        // self.runtime.transfer(...)

        let num_outcomes = outcomes.len();
        let market = MarketState {
            question,
            outcomes,
            creator: creator.clone(),
            status: MarketStatus::Open,
            b_initial,
            b_current: b_initial,
            shares: vec![0.0; num_outcomes],
            liquidity_sensitivity,
            initial_liquidity,
            total_collected: 0.0,
            fee_collected: 0.0,
            fee_rate,
            winning_outcome: None,
            resolved_at: None,
        };

        self.state.markets.insert(&market_id, market).expect("Failed to insert market");
        Ok(())
    }

    /// Buy shares in an outcome
    async fn buy_shares(
        &mut self,
        market_id: u64,
        outcome: u32,
        quantity: u64,
    ) -> Result<()> {
        let quantity = decode_amount(quantity);
        let mut market = self.state.markets
            .get(&market_id)
            .await?
            .ok_or_else(|| anyhow::anyhow!("Market not found"))?;

        if market.status != MarketStatus::Open {
            bail!("Market is not open");
        }

        if outcome as usize >= market.shares.len() {
            bail!("Invalid outcome index");
        }

        if quantity <= 0.0 {
            bail!("Quantity must be positive");
        }

        let user_address = self.get_user_address();
        let shares_old = market.shares.clone();
        let b_old = market.b_current;

        let mut shares_new = shares_old.clone();
        shares_new[outcome as usize] += quantity;
        let b_new = calculate_b_dynamic(
            market.b_initial,
            &shares_new,
            market.liquidity_sensitivity,
        );

        let base_cost = calculate_cost_to_buy(&shares_old, &shares_new, b_old, b_new);
        let fee = base_cost * (market.fee_rate as f64 / 100.0);
        let total_cost = base_cost + fee;

        // TODO: Transfer funds from user to contract
        // self.runtime.transfer(...)

        // Update market state
        market.shares = shares_new;
        market.b_current = b_new;
        market.total_collected += base_cost;
        market.fee_collected += fee;

        // Update user shares
        let user_key = (market_id, user_address.clone());
        let mut user_shares = self.state.user_shares
            .get(&user_key)
            .await?
            .unwrap_or_else(|| UserShares {
                shares: vec![0.0; market.shares.len()],
                total_spent: 0.0,
            });
        
        if user_shares.shares.len() != market.shares.len() {
            user_shares.shares.resize(market.shares.len(), 0.0);
        }
        user_shares.shares[outcome as usize] += quantity;
        user_shares.total_spent += total_cost;

        self.state.user_shares.insert(&user_key, user_shares).expect("Failed to insert user shares");
        self.state.markets.insert(&market_id, market).expect("Failed to insert market");

        Ok(())
    }

    /// Resolve a market
    async fn resolve_market(
        &mut self,
        market_id: u64,
        winning_outcome: u32,
    ) -> Result<()> {
        let mut market = self.state.markets
            .get(&market_id)
            .await?
            .ok_or_else(|| anyhow::anyhow!("Market not found"))?;

        if market.status != MarketStatus::Open {
            bail!("Market already resolved or closed");
        }

        if winning_outcome as usize >= market.shares.len() {
            bail!("Invalid winning outcome");
        }

        market.status = MarketStatus::Resolved;
        market.winning_outcome = Some(winning_outcome);
        market.resolved_at = Some(0); // TODO: Get timestamp from runtime

        self.state.markets.insert(&market_id, market).expect("Failed to insert market");
        Ok(())
    }

    /// Calculate payout for a user
    async fn calculate_user_payout(
        &self,
        market_id: u64,
        user_address: &str,
    ) -> Result<f64> {
        let market = self.state.markets
            .get(&market_id)
            .await?
            .ok_or_else(|| anyhow::anyhow!("Market not found"))?;

        if market.status != MarketStatus::Resolved {
            bail!("Market not resolved");
        }

        let winning_outcome = market.winning_outcome
            .ok_or_else(|| anyhow::anyhow!("No winning outcome set"))?;

        let user_key = (market_id, user_address.to_string());
        let user_shares = self.state.user_shares
            .get(&user_key)
            .await?
            .unwrap_or_else(|| UserShares::default());

        if user_shares.shares.len() <= winning_outcome as usize {
            return Ok(0.0);
        }

        let user_winning_shares = user_shares.shares[winning_outcome as usize];
        if user_winning_shares == 0.0 {
            return Ok(0.0);
        }

        let total_pool = market.initial_liquidity + market.total_collected;
        let total_winning_shares = market.shares[winning_outcome as usize];
        
        if total_winning_shares == 0.0 {
            return Ok(0.0);
        }

        let payout_per_share = total_pool / total_winning_shares;
        let user_payout = user_winning_shares * payout_per_share;

        Ok(user_payout)
    }

    /// Claim payout for a user
    async fn claim_payout(
        &mut self,
        market_id: u64,
    ) -> Result<()> {
        let user_address = self.get_user_address();
        let payout = self.calculate_user_payout(market_id, &user_address).await?;

        if payout <= 0.0 {
            bail!("No payout available");
        }

        // TODO: Transfer payout to user
        // self.runtime.transfer(...)

        Ok(())
    }
}

