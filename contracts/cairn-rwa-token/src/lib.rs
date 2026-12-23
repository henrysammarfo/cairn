#![no_std]

use cairn_interfaces::{
    OracleQuote, INSTANCE_BUMP_AMOUNT, INSTANCE_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT,
    PERSISTENT_BUMP_THRESHOLD,
};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, token::TokenInterface,
    Address, Env, MuxedAddress, String,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    InvalidAmount = 3,
    InsufficientUnfrozenBalance = 4,
    InsufficientBalance = 5,
    InsufficientAllowance = 6,
    UnauthorizedFreeze = 7,
    Overflow = 8,
    OraclePriceStale = 9,
    NegativePrice = 10,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    FreezeOperator,
    Name,
    Symbol,
    Decimals,
    TotalSupply,
    Balance(Address),
    Frozen(Address),
    Allowance(Address, Address),
    AllowanceExpiry(Address, Address),
    Verified(Address),
    OraclePrice,
    OracleTs,
    MaxOracleAge,
}

#[contract]
pub struct CairnRwaToken;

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

fn require_init(env: &Env) {
    bump_instance(env);
    if !env.storage().instance().has(&DataKey::Admin) {
        panic_with_error!(env, Error::NotInitialized);
    }
}

fn admin(env: &Env) -> Address {
    require_init(env);
    match env.storage().instance().get(&DataKey::Admin) {
        Some(a) => a,
        None => panic_with_error!(env, Error::NotInitialized),
    }
}

fn read_i128(env: &Env, key: &DataKey) -> i128 {
    if env.storage().persistent().has(key) {
        bump_persistent(env, key);
        env.storage().persistent().get(key).unwrap_or(0)
    } else {
        0
    }
}

fn write_i128(env: &Env, key: &DataKey, value: i128) {
    env.storage().persistent().set(key, &value);
    bump_persistent(env, key);
}

fn require_positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
}

fn checked_add(env: &Env, a: i128, b: i128) -> i128 {
    match a.checked_add(b) {
        Some(v) => v,
        None => panic_with_error!(env, Error::Overflow),
    }
}

fn checked_sub(env: &Env, a: i128, b: i128) -> i128 {
    match a.checked_sub(b) {
        Some(v) => v,
        None => panic_with_error!(env, Error::Overflow),
    }
}

/// CAP-84: resolve the ledger address before reading a muxed id.
fn resolve_muxed(to: &MuxedAddress) -> (Address, Option<u64>) {
    let address = to.address();
    let id = to.id();
    (address, id)
}

fn unfrozen_of(env: &Env, id: &Address) -> i128 {
    let bal = read_i128(env, &DataKey::Balance(id.clone()));
    let frozen = read_i128(env, &DataKey::Frozen(id.clone()));
    if frozen > bal {
        0
    } else {
        bal - frozen
    }
}

fn spend_allowance(env: &Env, from: &Address, spender: &Address, amount: i128) {
    let key = DataKey::Allowance(from.clone(), spender.clone());
    let exp_key = DataKey::AllowanceExpiry(from.clone(), spender.clone());
    let expiry = if env.storage().persistent().has(&exp_key) {
        bump_persistent(env, &exp_key);
        env.storage().persistent().get(&exp_key).unwrap_or(0u32)
    } else {
        0u32
    };
    if expiry < env.ledger().sequence() {
        panic_with_error!(env, Error::InsufficientAllowance);
    }
    let current = read_i128(env, &key);
    if current < amount {
        panic_with_error!(env, Error::InsufficientAllowance);
    }
    write_i128(env, &key, checked_sub(env, current, amount));
}

fn move_unfrozen(env: &Env, from: &Address, to: &Address, amount: i128) {
    require_positive(env, amount);
    let from_bal = read_i128(env, &DataKey::Balance(from.clone()));
    let available = unfrozen_of(env, from);
    if available < amount {
        panic_with_error!(env, Error::InsufficientUnfrozenBalance);
    }
    if from_bal < amount {
        panic_with_error!(env, Error::InsufficientBalance);
    }
    write_i128(
        env,
        &DataKey::Balance(from.clone()),
        checked_sub(env, from_bal, amount),
    );
    let to_bal = read_i128(env, &DataKey::Balance(to.clone()));
    write_i128(
        env,
        &DataKey::Balance(to.clone()),
        checked_add(env, to_bal, amount),
    );
}

#[contractimpl]
impl CairnRwaToken {
    pub fn __constructor(env: Env, admin: Address, max_oracle_age: u64) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(
            &DataKey::Name,
            &String::from_str(&env, "Cairn Tokenized T-Bill"),
        );
        env.storage()
            .instance()
            .set(&DataKey::Symbol, &String::from_str(&env, "tTBILL"));
        env.storage().instance().set(&DataKey::Decimals, &7u32);
        env.storage().instance().set(&DataKey::TotalSupply, &0i128);
        env.storage()
            .instance()
            .set(&DataKey::MaxOracleAge, &max_oracle_age);
        env.storage().instance().set(&DataKey::OraclePrice, &0i128);
        env.storage().instance().set(&DataKey::OracleTs, &0u64);
        bump_instance(&env);
    }

    pub fn mint(env: Env, to: Address, amount: i128) {
        admin(&env).require_auth();
        require_positive(&env, amount);
        let bal = read_i128(&env, &DataKey::Balance(to.clone()));
        write_i128(&env, &DataKey::Balance(to), checked_add(&env, bal, amount));
        let supply: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSupply)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::TotalSupply, &checked_add(&env, supply, amount));
        bump_instance(&env);
    }

    pub fn set_freeze_operator(env: Env, operator: Address) {
        admin(&env).require_auth();
        env.storage()
            .instance()
            .set(&DataKey::FreezeOperator, &operator);
        bump_instance(&env);
    }

    pub fn freeze_partial(env: Env, holder: Address, amount: i128) {
        require_init(&env);
        require_positive(&env, amount);
        let operator: Address = match env.storage().instance().get(&DataKey::FreezeOperator) {
            Some(op) => op,
            None => panic_with_error!(&env, Error::UnauthorizedFreeze),
        };
        operator.require_auth();
        let available = unfrozen_of(&env, &holder);
        if available < amount {
            panic_with_error!(&env, Error::InsufficientUnfrozenBalance);
        }
        let frozen = read_i128(&env, &DataKey::Frozen(holder.clone()));
        write_i128(
            &env,
            &DataKey::Frozen(holder),
            checked_add(&env, frozen, amount),
        );
    }

    pub fn unfreeze_partial(env: Env, holder: Address, amount: i128) {
        require_init(&env);
        require_positive(&env, amount);
        let operator: Address = match env.storage().instance().get(&DataKey::FreezeOperator) {
            Some(op) => op,
            None => panic_with_error!(&env, Error::UnauthorizedFreeze),
        };
        operator.require_auth();
        let frozen = read_i128(&env, &DataKey::Frozen(holder.clone()));
        if frozen < amount {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        write_i128(
            &env,
            &DataKey::Frozen(holder),
            checked_sub(&env, frozen, amount),
        );
    }

    pub fn frozen_balance(env: Env, id: Address) -> i128 {
        require_init(&env);
        read_i128(&env, &DataKey::Frozen(id))
    }

    pub fn unfrozen_balance(env: Env, id: Address) -> i128 {
        require_init(&env);
        unfrozen_of(&env, &id)
    }

    pub fn set_verified(env: Env, account: Address, verified: bool) {
        admin(&env).require_auth();
        let key = DataKey::Verified(account);
        env.storage().persistent().set(&key, &verified);
        bump_persistent(&env, &key);
    }

    pub fn is_verified(env: Env, account: Address) -> bool {
        require_init(&env);
        let key = DataKey::Verified(account);
        if env.storage().persistent().has(&key) {
            bump_persistent(&env, &key);
            env.storage().persistent().get(&key).unwrap_or(false)
        } else {
            false
        }
    }

    pub fn set_price(env: Env, price: i128, timestamp: u64) {
        admin(&env).require_auth();
        if price <= 0 {
            panic_with_error!(&env, Error::NegativePrice);
        }
        env.storage().instance().set(&DataKey::OraclePrice, &price);
        env.storage().instance().set(&DataKey::OracleTs, &timestamp);
        bump_instance(&env);
    }

    pub fn get_price(env: Env) -> OracleQuote {
        require_init(&env);
        let price: i128 = env
            .storage()
            .instance()
            .get(&DataKey::OraclePrice)
            .unwrap_or(0);
        let timestamp: u64 = env
            .storage()
            .instance()
            .get(&DataKey::OracleTs)
            .unwrap_or(0);
        OracleQuote { price, timestamp }
    }

    pub fn require_fresh_price(env: Env) -> OracleQuote {
        let quote = Self::get_price(env.clone());
        let max_age: u64 = env
            .storage()
            .instance()
            .get(&DataKey::MaxOracleAge)
            .unwrap_or(300);
        let now = env.ledger().timestamp();
        if quote.timestamp == 0 || now.saturating_sub(quote.timestamp) > max_age {
            panic_with_error!(&env, Error::OraclePriceStale);
        }
        quote
    }

    pub fn max_oracle_age(env: Env) -> u64 {
        require_init(&env);
        env.storage()
            .instance()
            .get(&DataKey::MaxOracleAge)
            .unwrap_or(300)
    }
}

#[contractimpl]
impl TokenInterface for CairnRwaToken {
    fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        require_init(&env);
        let exp_key = DataKey::AllowanceExpiry(from.clone(), spender.clone());
        let expiry = if env.storage().persistent().has(&exp_key) {
            bump_persistent(&env, &exp_key);
            env.storage().persistent().get(&exp_key).unwrap_or(0u32)
        } else {
            0u32
        };
        if expiry < env.ledger().sequence() {
            return 0;
        }
        read_i128(&env, &DataKey::Allowance(from, spender))
    }

    fn approve(env: Env, from: Address, spender: Address, amount: i128, live_until_ledger: u32) {
        require_init(&env);
        from.require_auth();
        if amount < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if amount > 0 && live_until_ledger < env.ledger().sequence() {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        write_i128(
            &env,
            &DataKey::Allowance(from.clone(), spender.clone()),
            amount,
        );
        let exp_key = DataKey::AllowanceExpiry(from, spender);
        env.storage().persistent().set(&exp_key, &live_until_ledger);
        bump_persistent(&env, &exp_key);
    }

    fn balance(env: Env, id: Address) -> i128 {
        require_init(&env);
        read_i128(&env, &DataKey::Balance(id))
    }

    fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        require_init(&env);
        from.require_auth();
        let (dest, mux_id) = resolve_muxed(&to);
        let _ = mux_id;
        move_unfrozen(&env, &from, &dest, amount);
    }

    fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        require_init(&env);
        spender.require_auth();
        spend_allowance(&env, &from, &spender, amount);
        move_unfrozen(&env, &from, &to, amount);
    }

    fn burn(env: Env, from: Address, amount: i128) {
        require_init(&env);
        from.require_auth();
        require_positive(&env, amount);
        let available = unfrozen_of(&env, &from);
        if available < amount {
            panic_with_error!(&env, Error::InsufficientUnfrozenBalance);
        }
        let bal = read_i128(&env, &DataKey::Balance(from.clone()));
        write_i128(
            &env,
            &DataKey::Balance(from),
            checked_sub(&env, bal, amount),
        );
        let supply: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSupply)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::TotalSupply, &checked_sub(&env, supply, amount));
        bump_instance(&env);
    }

    fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        require_init(&env);
        spender.require_auth();
        spend_allowance(&env, &from, &spender, amount);
        require_positive(&env, amount);
        let available = unfrozen_of(&env, &from);
        if available < amount {
            panic_with_error!(&env, Error::InsufficientUnfrozenBalance);
        }
        let bal = read_i128(&env, &DataKey::Balance(from.clone()));
        write_i128(
            &env,
            &DataKey::Balance(from),
            checked_sub(&env, bal, amount),
        );
        let supply: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSupply)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::TotalSupply, &checked_sub(&env, supply, amount));
        bump_instance(&env);
    }

    fn decimals(env: Env) -> u32 {
        require_init(&env);
        env.storage()
            .instance()
            .get(&DataKey::Decimals)
            .unwrap_or(7)
    }

    fn name(env: Env) -> String {
        require_init(&env);
        match env.storage().instance().get(&DataKey::Name) {
            Some(n) => n,
            None => String::from_str(&env, "Cairn Tokenized T-Bill"),
        }
    }

    fn symbol(env: Env) -> String {
        require_init(&env);
        match env.storage().instance().get(&DataKey::Symbol) {
            Some(n) => n,
            None => String::from_str(&env, "tTBILL"),
        }
    }
}

#[cfg(test)]
mod test;
