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
    fn test_b_dynamic_basic() {
        let b_initial = 100.0;
        let shares = vec![10.0, 20.0];
        let sensitivity = 0.5;
        
        let b = calculate_b_dynamic(b_initial, &shares, sensitivity);
        // b = 100 + 0.5 * 30 = 115.0
        assert!((b - 115.0).abs() < 0.001);
    }

    #[test]
    fn test_b_dynamic_minimum() {
        let b_initial = 100.0;
        let shares = vec![0.0, 0.0];
        let sensitivity = 0.5;
        
        let b = calculate_b_dynamic(b_initial, &shares, sensitivity);
        // Should be at least 10% of initial
        assert!(b >= b_initial * 0.1);
    }

    #[test]
    fn test_cost_function_empty() {
        let cost = cost_function(&[], 100.0);
        assert_eq!(cost, 0.0);
    }

    #[test]
    fn test_cost_function_basic() {
        let shares = vec![10.0, 10.0];
        let b = 100.0;
        let cost = cost_function(&shares, b);
        assert!(cost > 0.0);
    }

    #[test]
    fn test_calculate_price() {
        let shares = vec![10.0, 10.0];
        let b = 100.0;
        let price = calculate_price(&shares, b, 0).unwrap();
        // Prices should sum to 1.0
        let price1 = calculate_price(&shares, b, 1).unwrap();
        assert!((price + price1 - 1.0).abs() < 0.001);
    }

    #[test]
    fn test_calculate_price_invalid() {
        let shares = vec![10.0, 10.0];
        let b = 100.0;
        let result = calculate_price(&shares, b, 5);
        assert!(result.is_err());
    }

    #[test]
    fn test_calculate_cost_to_buy() {
        let shares_old = vec![0.0, 0.0];
        let shares_new = vec![10.0, 0.0];
        let b_old = 100.0;
        let b_new = calculate_b_dynamic(100.0, &shares_new, 0.5);
        
        let cost = calculate_cost_to_buy(&shares_old, &shares_new, b_old, b_new);
        assert!(cost > 0.0);
    }

    #[test]
    fn test_max_loss_bound() {
        let b_initial = 100.0;
        let num_outcomes = 2;
        let max_loss = max_loss_bound(b_initial, num_outcomes);
        // max_loss = 100 * ln(2) ≈ 69.31
        assert!((max_loss - 69.31).abs() < 1.0);
    }

    #[test]
    fn test_prices_sum_to_one() {
        let shares = vec![5.0, 10.0, 15.0];
        let b = 100.0;
        let mut sum = 0.0;
        for i in 0..shares.len() {
            sum += calculate_price(&shares, b, i).unwrap();
        }
        assert!((sum - 1.0).abs() < 0.001);
    }
}
