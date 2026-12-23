//! Phase-2 hook for OpenZeppelin ERC-7984 confidential settlement.
//! Day 1 ships the trait only. No ZK proofs, no WASM prover, no live adapter.

use soroban_sdk::{Address, BytesN, Env};

/// Forward-compatible settlement adapter. Implementations belong in Phase 2.
pub trait ConfidentialSettlementAdapter {
    /// Commit a confidential payout without revealing the amount on the public ledger.
    fn commit_settlement(
        env: Env,
        from: Address,
        to: Address,
        commitment: BytesN<32>,
    ) -> BytesN<32>;

    /// Reveal-and-settle against a previously stored commitment. Phase 2 only.
    fn settle_commitment(env: Env, commitment: BytesN<32>, amount: i128);
}
