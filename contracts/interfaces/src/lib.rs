#![no_std]

pub mod confidential_adapter;
pub mod ttl;

pub use confidential_adapter::ConfidentialSettlementAdapter;
pub use ttl::*;

use soroban_sdk::{contracterror, contracttype, Address, BytesN};

/// Shared lien status codes stored as u32 so v1 and v2 Wasms agree.
pub const LIEN_ACTIVE: u32 = 1;
pub const LIEN_REPAID: u32 = 2;
pub const LIEN_LIQUIDATED: u32 = 3;

/// Default liquidation threshold: 80.00% LTV.
pub const DEFAULT_LIQ_THRESHOLD_BPS: u32 = 8_000;
/// Default max oracle age: 300 seconds.
pub const DEFAULT_MAX_ORACLE_AGE: u64 = 300;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OracleQuote {
    pub price: i128,
    pub timestamp: u64,
}

/// CAP-86 sparse-map lien record. v1 stores the required fields only.
/// v2 adds `max_ltv_bps` and `legal_doc_hash` as `Option<T>` so a v1 map
/// deserializes with those fields as `None`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LienRecordV1 {
    pub id: u64,
    pub borrower: Address,
    pub collateral_token: Address,
    pub collateral_amount: i128,
    pub frozen_amount: i128,
    pub borrowed_amount: i128,
    pub status: u32,
    pub opened_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LienRecordV2 {
    pub id: u64,
    pub borrower: Address,
    pub collateral_token: Address,
    pub collateral_amount: i128,
    pub frozen_amount: i128,
    pub borrowed_amount: i128,
    pub status: u32,
    pub opened_at: u64,
    pub max_ltv_bps: Option<u32>,
    pub legal_doc_hash: Option<BytesN<32>>,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum SharedError {
    InvalidAmount = 1,
    Overflow = 2,
}
