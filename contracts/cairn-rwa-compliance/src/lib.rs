#![no_std]

use cairn_interfaces::{
    INSTANCE_BUMP_AMOUNT, INSTANCE_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT,
    PERSISTENT_BUMP_THRESHOLD,
};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, Address, Env,
};
use stellar_tokens::rwa::{
    compliance::{AccountSnapshot, TransferKind},
    RWAError,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Verified(Address),
    TransferCount,
}

#[contract]
pub struct CairnRwaCompliance;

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

fn admin(env: &Env) -> Address {
    bump_instance(env);
    match env.storage().instance().get(&DataKey::Admin) {
        Some(a) => a,
        None => panic_with_error!(env, Error::NotInitialized),
    }
}

#[contractimpl]
impl CairnRwaCompliance {
    pub fn __constructor(env: Env, admin: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::TransferCount, &0u64);
        bump_instance(&env);
    }

    pub fn set_verified(env: Env, account: Address, verified: bool) {
        admin(&env).require_auth();
        let key = DataKey::Verified(account);
        env.storage().persistent().set(&key, &verified);
        bump_persistent(&env, &key);
    }

    pub fn is_verified(env: Env, account: Address) -> bool {
        bump_instance(&env);
        let key = DataKey::Verified(account);
        if env.storage().persistent().has(&key) {
            bump_persistent(&env, &key);
            env.storage().persistent().get(&key).unwrap_or(false)
        } else {
            false
        }
    }

    /// OpenZeppelin RWA IdentityVerifier hook: panics with RWAError::IdentityVerificationFailed (#304)
    /// when the address is not KYC-verified.
    pub fn verify_identity(env: Env, account: Address) {
        if !Self::is_verified(env.clone(), account) {
            panic_with_error!(&env, RWAError::IdentityVerificationFailed);
        }
    }

    /// OpenZeppelin RWA IdentityVerifier hook for balance recovery.
    pub fn recovery_target(env: Env, _old_account: Address) -> Option<Address> {
        bump_instance(&env);
        None
    }

    /// OpenZeppelin RWA Compliance hook called after transfers.
    pub fn transferred(
        env: Env,
        _from: AccountSnapshot,
        _to: AccountSnapshot,
        _amount: i128,
        _kind: TransferKind,
        _token: Address,
    ) {
        let count: u64 = env.storage().instance().get(&DataKey::TransferCount).unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::TransferCount, &count.saturating_add(1));
        bump_instance(&env);
    }

    /// OpenZeppelin RWA Compliance hook called after mints.
    pub fn created(env: Env, _to: AccountSnapshot, _amount: i128, _token: Address) {
        bump_instance(&env);
    }

    /// OpenZeppelin RWA Compliance hook called after burns.
    pub fn destroyed(env: Env, _from: AccountSnapshot, _amount: i128, _token: Address) {
        bump_instance(&env);
    }

    pub fn transfer_count(env: Env) -> u64 {
        bump_instance(&env);
        env.storage().instance().get(&DataKey::TransferCount).unwrap_or(0)
    }
}
