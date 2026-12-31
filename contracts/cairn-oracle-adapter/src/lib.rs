#![no_std]

use cairn_interfaces::{OracleQuote, INSTANCE_BUMP_AMOUNT, INSTANCE_BUMP_THRESHOLD};
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error,
    Address, Env, Symbol,
};

/// Normalized 7-decimal price scale (10_000_000 = $1.00).
pub const TARGET_DECIMALS: u32 = 7;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    PriceUnavailable = 3,
    Overflow = 8,
    OraclePriceStale = 9,
    NegativePrice = 10,
}

/// SEP-40 Asset enum as defined by Reflector Network.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ReflectorAsset {
    Stellar(Address),
    Other(Symbol),
}

/// SEP-40 PriceData struct as returned by Reflector Network.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "ReflectorClient")]
pub trait ReflectorInterface {
    fn decimals(env: Env) -> u32;
    fn lastprice(env: Env, asset: ReflectorAsset) -> Option<PriceData>;
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdapterConfig {
    pub admin: Address,
    pub reflector: Address,
    pub asset: Symbol,
    pub max_oracle_age: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
}

#[contract]
pub struct CairnOracleAdapter;

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

fn load_config(env: &Env) -> AdapterConfig {
    bump_instance(env);
    match env.storage().instance().get(&DataKey::Config) {
        Some(c) => c,
        None => panic_with_error!(env, Error::NotInitialized),
    }
}

fn normalize_price(env: &Env, raw_price: i128, feed_decimals: u32) -> i128 {
    if raw_price <= 0 {
        panic_with_error!(env, Error::NegativePrice);
    }
    if feed_decimals == TARGET_DECIMALS {
        raw_price
    } else if feed_decimals > TARGET_DECIMALS {
        let diff = feed_decimals - TARGET_DECIMALS;
        let divisor = match 10i128.checked_pow(diff) {
            Some(d) => d,
            None => panic_with_error!(env, Error::Overflow),
        };
        let normalized = raw_price / divisor;
        if normalized <= 0 {
            panic_with_error!(env, Error::NegativePrice);
        }
        normalized
    } else {
        let diff = TARGET_DECIMALS - feed_decimals;
        let factor = match 10i128.checked_pow(diff) {
            Some(f) => f,
            None => panic_with_error!(env, Error::Overflow),
        };
        match raw_price.checked_mul(factor) {
            Some(v) => v,
            None => panic_with_error!(env, Error::Overflow),
        }
    }
}

#[contractimpl]
impl CairnOracleAdapter {
    pub fn __constructor(
        env: Env,
        admin: Address,
        reflector: Address,
        asset: Symbol,
        max_oracle_age: u64,
    ) {
        if env.storage().instance().has(&DataKey::Config) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        env.storage().instance().set(
            &DataKey::Config,
            &AdapterConfig {
                admin,
                reflector,
                asset,
                max_oracle_age,
            },
        );
        bump_instance(&env);
    }

    pub fn config(env: Env) -> AdapterConfig {
        load_config(&env)
    }

    pub fn max_oracle_age(env: Env) -> u64 {
        load_config(&env).max_oracle_age
    }

    pub fn set_max_oracle_age(env: Env, max_oracle_age: u64) {
        let mut cfg = load_config(&env);
        cfg.admin.require_auth();
        cfg.max_oracle_age = max_oracle_age;
        env.storage().instance().set(&DataKey::Config, &cfg);
        bump_instance(&env);
    }

    /// Reads the latest live SEP-40 price from Reflector and normalizes to 7 decimals.
    pub fn get_price(env: Env) -> OracleQuote {
        let cfg = load_config(&env);
        let client = ReflectorClient::new(&env, &cfg.reflector);
        let decimals = client.decimals();
        let data = match client.lastprice(&ReflectorAsset::Other(cfg.asset)) {
            Some(d) => d,
            None => panic_with_error!(&env, Error::PriceUnavailable),
        };
        let price = normalize_price(&env, data.price, decimals);
        OracleQuote {
            price,
            timestamp: data.timestamp,
        }
    }

    /// Reads the live Reflector SEP-40 quote and panics with #9 (OraclePriceStale) if older than max_oracle_age.
    pub fn require_fresh_price(env: Env) -> OracleQuote {
        let cfg = load_config(&env);
        let quote = Self::get_price(env.clone());
        let now = env.ledger().timestamp();
        if now.saturating_sub(quote.timestamp) > cfg.max_oracle_age {
            panic_with_error!(&env, Error::OraclePriceStale);
        }
        quote
    }
}

#[cfg(test)]
mod test;
