#![no_std]

use cairn_interfaces::{
    INSTANCE_BUMP_AMOUNT, INSTANCE_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT,
    PERSISTENT_BUMP_THRESHOLD,
};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, Address, BytesN,
    ContractExecutable, ContractExecutableRef, Env, Executable, String,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    Unauthorized = 3,
    WasmMissing = 4,
    Overflow = 5,
    VaultNotFound = 6,
    AlreadyPinned = 7,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    VaultCount,
    Vault(u32),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FactoryConfig {
    pub governance: Address,
    pub account_wasm: BytesN<32>,
    pub lien_wasm: BytesN<32>,
    pub fleet_version: u32,
    pub beacon_epoch: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultRecord {
    pub address: Address,
    pub kind: u32,
    pub pinned: bool,
}

pub const KIND_ACCOUNT: u32 = 1;
pub const KIND_LIEN: u32 = 2;

#[contract]
pub struct CairnFactory;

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

fn load_config(env: &Env) -> FactoryConfig {
    bump_instance(env);
    match env.storage().instance().get(&DataKey::Config) {
        Some(c) => c,
        None => panic_with_error!(env, Error::NotInitialized),
    }
}

fn save_config(env: &Env, config: &FactoryConfig) {
    env.storage().instance().set(&DataKey::Config, config);
    bump_instance(env);
}

fn account_tag(env: &Env) -> String {
    String::from_str(env, "account")
}

fn lien_tag(env: &Env) -> String {
    String::from_str(env, "lien")
}

fn record_vault(env: &Env, address: Address, kind: u32) {
    let count: u32 = env
        .storage()
        .instance()
        .get(&DataKey::VaultCount)
        .unwrap_or(0);
    let next = match count.checked_add(1) {
        Some(v) => v,
        None => panic_with_error!(env, Error::Overflow),
    };
    env.storage().instance().set(&DataKey::VaultCount, &next);
    bump_instance(env);
    let key = DataKey::Vault(count);
    env.storage().persistent().set(
        &key,
        &VaultRecord {
            address,
            kind,
            pinned: false,
        },
    );
    bump_persistent(env, &key);
}

fn salt_from_u32(env: &Env, n: u32) -> BytesN<32> {
    let mut bytes = [0u8; 32];
    bytes[28] = ((n >> 24) & 0xff) as u8;
    bytes[29] = ((n >> 16) & 0xff) as u8;
    bytes[30] = ((n >> 8) & 0xff) as u8;
    bytes[31] = (n & 0xff) as u8;
    BytesN::from_array(env, &bytes)
}

#[contractimpl]
impl CairnFactory {
    pub fn __constructor(
        env: Env,
        governance: Address,
        account_wasm: BytesN<32>,
        lien_wasm: BytesN<32>,
    ) {
        if env.storage().instance().has(&DataKey::Config) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        env.executable_refs().set(&account_tag(&env), &account_wasm);
        env.executable_refs().set(&lien_tag(&env), &lien_wasm);
        env.executable_refs().extend_ttl(
            &account_tag(&env),
            PERSISTENT_BUMP_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );
        env.executable_refs().extend_ttl(
            &lien_tag(&env),
            PERSISTENT_BUMP_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );
        save_config(
            &env,
            &FactoryConfig {
                governance,
                account_wasm,
                lien_wasm,
                fleet_version: 1,
                beacon_epoch: 1,
            },
        );
        env.storage().instance().set(&DataKey::VaultCount, &0u32);
        bump_instance(&env);
    }

    pub fn config(env: Env) -> FactoryConfig {
        load_config(&env)
    }

    pub fn beacon_epoch(env: Env) -> u32 {
        load_config(&env).beacon_epoch
    }

    pub fn resolved_account_wasm(env: Env) -> BytesN<32> {
        bump_instance(&env);
        match env.executable_refs().get(&account_tag(&env)) {
            Some(h) => {
                env.executable_refs().extend_ttl(
                    &account_tag(&env),
                    PERSISTENT_BUMP_THRESHOLD,
                    PERSISTENT_BUMP_AMOUNT,
                );
                h
            }
            None => panic_with_error!(&env, Error::WasmMissing),
        }
    }

    pub fn deploy_account(env: Env, root_admin: Address, token: Address) -> Address {
        let config = load_config(&env);
        config.governance.require_auth();
        let count: u32 = env
            .storage()
            .instance()
            .get(&DataKey::VaultCount)
            .unwrap_or(0);
        let salt = salt_from_u32(&env, count);
        let factory = env.current_contract_address();
        let address = env.deployer().with_current_contract(salt).deploy_contract(
            ContractExecutable::ExternalRef(ContractExecutableRef {
                owner: factory.clone(),
                tag: account_tag(&env),
            }),
            (root_admin, factory, token, config.beacon_epoch),
        );
        record_vault(&env, address.clone(), KIND_ACCOUNT);
        address
    }

    pub fn deploy_lien(
        env: Env,
        admin: Address,
        token: Address,
        identity: Address,
        oracle: Address,
    ) -> Address {
        let config = load_config(&env);
        config.governance.require_auth();
        let _ = config;
        let count: u32 = env
            .storage()
            .instance()
            .get(&DataKey::VaultCount)
            .unwrap_or(0);
        let salt = salt_from_u32(&env, count.saturating_add(10_000));
        let factory = env.current_contract_address();
        let address = env.deployer().with_current_contract(salt).deploy_contract(
            ContractExecutable::ExternalRef(ContractExecutableRef {
                owner: factory.clone(),
                tag: lien_tag(&env),
            }),
            (admin, token, identity, oracle, factory),
        );
        record_vault(&env, address.clone(), KIND_LIEN);
        address
    }

    pub fn upgrade_fleet(env: Env, account_wasm: BytesN<32>, lien_wasm: BytesN<32>) {
        let mut config = load_config(&env);
        config.governance.require_auth();
        env.executable_refs().set(&account_tag(&env), &account_wasm);
        env.executable_refs().set(&lien_tag(&env), &lien_wasm);
        env.executable_refs().extend_ttl(
            &account_tag(&env),
            PERSISTENT_BUMP_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );
        env.executable_refs().extend_ttl(
            &lien_tag(&env),
            PERSISTENT_BUMP_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );
        config.account_wasm = account_wasm;
        config.lien_wasm = lien_wasm;
        config.fleet_version = match config.fleet_version.checked_add(1) {
            Some(v) => v,
            None => panic_with_error!(&env, Error::Overflow),
        };
        config.beacon_epoch = match config.beacon_epoch.checked_add(1) {
            Some(v) => v,
            None => panic_with_error!(&env, Error::Overflow),
        };
        save_config(&env, &config);
    }

    pub fn mark_pinned(env: Env, vault: Address) {
        let config = load_config(&env);
        vault.require_auth();
        let count: u32 = env
            .storage()
            .instance()
            .get(&DataKey::VaultCount)
            .unwrap_or(0);
        let mut found = false;
        let mut i = 0u32;
        while i < count {
            let key = DataKey::Vault(i);
            if env.storage().persistent().has(&key) {
                bump_persistent(&env, &key);
                if let Some(mut rec) = env.storage().persistent().get::<DataKey, VaultRecord>(&key)
                {
                    if rec.address == vault {
                        rec.pinned = true;
                        env.storage().persistent().set(&key, &rec);
                        bump_persistent(&env, &key);
                        found = true;
                        break;
                    }
                }
            }
            i = match i.checked_add(1) {
                Some(v) => v,
                None => panic_with_error!(&env, Error::Overflow),
            };
        }
        if !found {
            panic_with_error!(&env, Error::VaultNotFound);
        }
        let _ = config;
    }

    pub fn vault_executable(env: Env, vault: Address) -> BytesN<32> {
        bump_instance(&env);
        match vault.executable() {
            Some(Executable::Wasm(hash)) => hash,
            _ => panic_with_error!(&env, Error::WasmMissing),
        }
    }

    pub fn vault(env: Env, index: u32) -> VaultRecord {
        bump_instance(&env);
        let key = DataKey::Vault(index);
        if !env.storage().persistent().has(&key) {
            panic_with_error!(&env, Error::VaultNotFound);
        }
        bump_persistent(&env, &key);
        match env.storage().persistent().get(&key) {
            Some(v) => v,
            None => panic_with_error!(&env, Error::VaultNotFound),
        }
    }
}

#[cfg(test)]
mod test;
