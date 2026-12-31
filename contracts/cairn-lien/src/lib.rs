#![no_std]

use cairn_interfaces::{
    LienRecordV2, OracleQuote, DEFAULT_LIQ_THRESHOLD_BPS, INSTANCE_BUMP_AMOUNT,
    INSTANCE_BUMP_THRESHOLD, LIEN_ACTIVE, LIEN_LIQUIDATED, LIEN_REPAID, PERSISTENT_BUMP_AMOUNT,
    PERSISTENT_BUMP_THRESHOLD,
};
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error, Address,
    BytesN, Env, Executable,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    InvalidAmount = 3,
    Overflow = 4,
    LienNotFound = 5,
    LienNotActive = 6,
    LiquidatorNotVerified = 7,
    OraclePriceStale = 8,
    LoanHealthy = 9,
    WasmHashMismatch = 10,
    InsufficientCollateral = 11,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    NextId,
    Lien(u64),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LienConfig {
    pub admin: Address,
    pub token: Address,
    pub identity: Address,
    pub oracle: Address,
    pub factory: Address,
    pub liq_threshold_bps: u32,
    pub pinned: bool,
}

#[contractclient(name = "IdentityClient")]
pub trait IdentityInterface {
    fn is_verified(env: Env, account: Address) -> bool;
}

#[contractclient(name = "OracleClient")]
pub trait OracleInterface {
    fn require_fresh_price(env: Env) -> OracleQuote;
}

/// OpenZeppelin stellar-tokens v0.9.0-rc.2 RWAToken native partial-freeze interface.
#[contractclient(name = "FreezeClient")]
pub trait FreezeInterface {
    fn freeze_partial_tokens(env: Env, user_address: Address, amount: i128, operator: Address);
    fn unfreeze_partial_tokens(env: Env, user_address: Address, amount: i128, operator: Address);
}

#[contract]
pub struct CairnLien;

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
}

fn load_config(env: &Env) -> LienConfig {
    bump_instance(env);
    match env.storage().instance().get(&DataKey::Config) {
        Some(c) => c,
        None => panic_with_error!(env, Error::NotInitialized),
    }
}

fn save_config(env: &Env, config: &LienConfig) {
    env.storage().instance().set(&DataKey::Config, config);
    bump_instance(env);
}

fn require_positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
}

fn load_lien(env: &Env, id: u64) -> LienRecordV2 {
    let key = DataKey::Lien(id);
    if !env.storage().persistent().has(&key) {
        panic_with_error!(env, Error::LienNotFound);
    }
    bump_persistent(env, &key);
    match env.storage().persistent().get(&key) {
        Some(r) => r,
        None => panic_with_error!(env, Error::LienNotFound),
    }
}

fn save_lien(env: &Env, record: &LienRecordV2) {
    let key = DataKey::Lien(record.id);
    env.storage().persistent().set(&key, record);
    bump_persistent(env, &key);
}

fn current_wasm_hash(env: &Env) -> BytesN<32> {
    match env.current_contract_address().executable() {
        Some(Executable::Wasm(hash)) => hash,
        _ => panic_with_error!(env, Error::WasmHashMismatch),
    }
}

fn enforce_optional_pin(env: &Env, expected: &Option<BytesN<32>>) {
    if let Some(pin) = expected {
        if current_wasm_hash(env) != *pin {
            panic_with_error!(env, Error::WasmHashMismatch);
        }
    }
}

fn ltv_bps(env: &Env, borrowed: i128, collateral: i128, price: i128) -> u32 {
    if collateral <= 0 || price <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    // price is normalized to 7 decimals (10_000_000 = $1.00) by CairnOracleAdapter (Reflector SEP-40)
    let collateral_value = match collateral.checked_mul(price) {
        Some(v) => v / 10_000_000,
        None => panic_with_error!(env, Error::Overflow),
    };
    if collateral_value <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    let scaled = match borrowed.checked_mul(10_000) {
        Some(v) => v,
        None => panic_with_error!(env, Error::Overflow),
    };
    let ltv = match scaled.checked_div(collateral_value) {
        Some(v) => v,
        None => panic_with_error!(env, Error::Overflow),
    };
    if ltv < 0 || ltv > u32::MAX as i128 {
        panic_with_error!(env, Error::Overflow);
    }
    ltv as u32
}

#[contractimpl]
impl CairnLien {
    pub fn __constructor(
        env: Env,
        admin: Address,
        token: Address,
        identity: Address,
        oracle: Address,
        factory: Address,
    ) {
        if env.storage().instance().has(&DataKey::Config) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        save_config(
            &env,
            &LienConfig {
                admin,
                token,
                identity,
                oracle,
                factory,
                liq_threshold_bps: DEFAULT_LIQ_THRESHOLD_BPS,
                pinned: false,
            },
        );
        env.storage().instance().set(&DataKey::NextId, &1u64);
        bump_instance(&env);
    }

    pub fn version(_env: Env) -> u32 {
        2
    }

    pub fn config(env: Env) -> LienConfig {
        load_config(&env)
    }

    pub fn wasm_hash(env: Env) -> BytesN<32> {
        bump_instance(&env);
        current_wasm_hash(&env)
    }

    pub fn pin_to_wasm(env: Env) {
        let mut config = load_config(&env);
        config.admin.require_auth();
        let hash = current_wasm_hash(&env);
        env.deployer()
            .update_current_contract(soroban_sdk::ContractExecutable::Wasm(hash));
        config.pinned = true;
        save_config(&env, &config);
    }

    pub fn pledge(
        env: Env,
        borrower: Address,
        collateral_amount: i128,
        borrowed_amount: i128,
        max_ltv_bps: Option<u32>,
        legal_doc_hash: Option<BytesN<32>>,
        expected_wasm_hash: Option<BytesN<32>>,
    ) -> u64 {
        let config = load_config(&env);
        borrower.require_auth();
        require_positive(&env, collateral_amount);
        require_positive(&env, borrowed_amount);
        enforce_optional_pin(&env, &expected_wasm_hash);
        let quote = OracleClient::new(&env, &config.oracle).require_fresh_price();
        let ltv = ltv_bps(&env, borrowed_amount, collateral_amount, quote.price);
        if let Some(max) = max_ltv_bps {
            if ltv > max {
                panic_with_error!(&env, Error::LoanHealthy);
            }
        }

        FreezeClient::new(&env, &config.token).freeze_partial_tokens(&borrower, &collateral_amount, &env.current_contract_address());

        let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
        let next = match id.checked_add(1) {
            Some(v) => v,
            None => panic_with_error!(&env, Error::Overflow),
        };
        env.storage().instance().set(&DataKey::NextId, &next);
        bump_instance(&env);

        save_lien(
            &env,
            &LienRecordV2 {
                id,
                borrower,
                collateral_token: config.token,
                collateral_amount,
                frozen_amount: collateral_amount,
                borrowed_amount,
                status: LIEN_ACTIVE,
                opened_at: env.ledger().timestamp(),
                max_ltv_bps,
                legal_doc_hash,
            },
        );
        id
    }

    pub fn repay(env: Env, borrower: Address, lien_id: u64) {
        let config = load_config(&env);
        borrower.require_auth();
        let mut lien = load_lien(&env, lien_id);
        if lien.borrower != borrower || lien.status != LIEN_ACTIVE {
            panic_with_error!(&env, Error::LienNotActive);
        }
        FreezeClient::new(&env, &config.token).unfreeze_partial_tokens(&borrower, &lien.frozen_amount, &env.current_contract_address());
        lien.status = LIEN_REPAID;
        lien.frozen_amount = 0;
        save_lien(&env, &lien);
    }

    pub fn liquidate(
        env: Env,
        liquidator: Address,
        lien_id: u64,
        expected_wasm_hash: Option<BytesN<32>>,
    ) {
        let config = load_config(&env);
        liquidator.require_auth();
        enforce_optional_pin(&env, &expected_wasm_hash);
        if !IdentityClient::new(&env, &config.identity).is_verified(&liquidator) {
            panic_with_error!(&env, Error::LiquidatorNotVerified);
        }
        let quote = OracleClient::new(&env, &config.oracle).require_fresh_price();
        let mut lien = load_lien(&env, lien_id);
        if lien.status != LIEN_ACTIVE {
            panic_with_error!(&env, Error::LienNotActive);
        }
        let ltv = ltv_bps(
            &env,
            lien.borrowed_amount,
            lien.collateral_amount,
            quote.price,
        );
        if ltv < config.liq_threshold_bps {
            panic_with_error!(&env, Error::LoanHealthy);
        }
        FreezeClient::new(&env, &config.token)
            .unfreeze_partial_tokens(&lien.borrower, &lien.frozen_amount, &env.current_contract_address());
        lien.status = LIEN_LIQUIDATED;
        lien.frozen_amount = 0;
        save_lien(&env, &lien);
    }

    pub fn get_lien(env: Env, lien_id: u64) -> LienRecordV2 {
        load_lien(&env, lien_id)
    }
}

#[cfg(test)]
mod test;
