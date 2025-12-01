// Copyright (c) Zefchain Labs, Inc.
// SPDX-License-Identifier: Apache-2.0

//! LS-LMSR Math Functions Module

use anyhow::{Result, bail};

/// Calculate dynamic liquidity parameter b(q)
/// Formula: b(q) = b_initial + α * Σ(q_i)
pub fn calculate_b_dynamic(
    b_initial: f64,
    shares: &[f64],
    liquidity_sensitivity: f64,
) -> f64 {
    let total_shares: f64 = shares.iter().sum();
    let b_min = b_initial * 0.1;
    let b_calculated = b_initial + liquidity_sensitivity * total_shares;
    b_calculated.max(b_min)
}

/// Cost function C(q) = b(q) * ln(Σ exp(q_i / b(q)))
pub fn cost_function(shares: &[f64], b: f64) -> f64 {
    if shares.is_empty() {
        return 0.0;
    }
    
    let sum_exp: f64 = shares
        .iter()
        .map(|&q| (q / b).exp())
        .sum();
    
    if sum_exp <= 0.0 {
        return 0.0;
    }
    
    b * sum_exp.ln()
}

/// Calculate price for outcome i
/// Formula: p_i = exp(q_i / b) / Σ exp(q_j / b)
pub fn calculate_price(shares: &[f64], b: f64, outcome: usize) -> Result<f64> {
    if outcome >= shares.len() {
        bail!("Invalid outcome index");
    }
    
    if shares.is_empty() {
        return Ok(0.0);
    }
    
    let exp_outcome = (shares[outcome] / b).exp();
    let sum_exp: f64 = shares
        .iter()
        .map(|&q| (q / b).exp())
        .sum();
    
    if sum_exp == 0.0 {
        Ok(1.0 / shares.len() as f64)
    } else {
        Ok(exp_outcome / sum_exp)
    }
}

/// Calculate cost to buy quantity q of outcome i
pub fn calculate_cost_to_buy(
    shares_old: &[f64],
    shares_new: &[f64],
    b_old: f64,
    b_new: f64,
) -> f64 {
    let cost_old = cost_function(shares_old, b_old);
    let cost_new = cost_function(shares_new, b_new);
    cost_new - cost_old
}

/// Calculate maximum loss bound for creator
pub fn max_loss_bound(b_initial: f64, num_outcomes: usize) -> f64 {
    b_initial * (num_outcomes as f64).ln()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_lmsr_price_calculation() {
        let shares = vec![0.0, 0.0];
        let b = 10.0;
        
        let price_0 = calculate_price(&shares, b, 0).unwrap();
        let price_1 = calculate_price(&shares, b, 1).unwrap();
        
        assert!((price_0 - 0.5).abs() < 0.001);
        assert!((price_1 - 0.5).abs() < 0.001);
    }

    #[test]
    fn test_dynamic_b_calculation() {
        let b_initial = 10.0;
        let shares = vec![1.0, 2.0];
        let alpha = 0.05;
        
        let b_dynamic = calculate_b_dynamic(b_initial, &shares, alpha);
        assert!((b_dynamic - 10.15).abs() < 0.001);
    }
}

