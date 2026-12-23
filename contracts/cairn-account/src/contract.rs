use cairn_interfaces::{
    INSTANCE_BUMP_AMOUNT, INSTANCE_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT, PERSISTENT_BUMP_THRESHOLD,
};
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    panic_with_error,
    token::TokenClient,
    Address, BytesN, Env, Executable, IntoVal, MuxedAddress, Symbol, TryFromVal, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    NoDelegates = 3,
    UnknownDelegate = 4,
    EpochRevoked = 5,
    SessionExpired = 6,
    VaultFrozen = 7,
    FnNotAllowed = 8,
    TargetNotAllowed = 9,
    RecipientNotAllowed = 10,
    CapExceeded = 11,
    WindowCapExceeded = 12,
    InvalidAmount = 13,
    Overflow = 14,
    WasmHashMismatch = 15,
    BeaconEpochMismatch = 16,
    MuxedAddressMismatch = 17,
    PrivilegeEscalation = 18,
    UnpinnedDelegate = 19,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub root_admin: Address,
    pub epoch: u64,
    pub frozen: bool,
    pub factory: Address,
    pub token: Address,
    pub beacon_epoch: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RolePolicy {
    pub role: u32,
    pub epoch: u64,
    pub max_per_tx: i128,
    pub window_cap: i128,
    pub window_secs: u64,
    pub spent: i128,
    pub window_start: u64,
    pub expires_at: u64,
    pub allowed_target: Address,
    pub allowed_fn: Symbol,
    pub expected_wasm_hash: BytesN<32>,
    pub beacon_epoch: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeptMeta {
    pub label: Symbol,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    Role(Address),
    Recipient(Address),
    Dept(u64),
}

pub const ROLE_TREASURY_ADMIN: u32 = 1;
pub const ROLE_PAYOUT_BOT: u32 = 2;
pub const ROLE_COLLATERAL_MANAGER: u32 = 3;

#[contract]
pub struct CairnAccount;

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

fn load_config(env: &Env) -> Config {
    bump_instance(env);
    match env.storage().instance().get(&DataKey::Config) {
        Some(c) => c,
        None => panic_with_error!(env, Error::NotInitialized),
    }
}

fn save_config(env: &Env, config: &Config) {
    env.storage().instance().set(&DataKey::Config, config);
    bump_instance(env);
}

fn load_role(env: &Env, delegate: &Address) -> RolePolicy {
    let key = DataKey::Role(delegate.clone());
    if !env.storage().persistent().has(&key) {
        panic_with_error!(env, Error::UnknownDelegate);
    }
    bump_persistent(env, &key);
    match env.storage().persistent().get(&key) {
        Some(p) => p,
        None => panic_with_error!(env, Error::UnknownDelegate),
    }
}

fn save_role(env: &Env, delegate: &Address, policy: &RolePolicy) {
    let key = DataKey::Role(delegate.clone());
    env.storage().persistent().set(&key, policy);
    bump_persistent(env, &key);
}

fn require_positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
}

fn current_wasm_hash(env: &Env) -> BytesN<32> {
    match env.current_contract_address().executable() {
        Some(Executable::Wasm(hash)) => hash,
        _ => panic_with_error!(env, Error::WasmHashMismatch),
    }
}

fn enforce_pin(env: &Env, policy: &RolePolicy, config: &Config) {
    let live = current_wasm_hash(env);
    if live != policy.expected_wasm_hash {
        panic_with_error!(env, Error::WasmHashMismatch);
    }
    if policy.beacon_epoch != config.beacon_epoch {
        panic_with_error!(env, Error::BeaconEpochMismatch);
    }
}

fn is_admin_fn(name: &Symbol, env: &Env) -> bool {
    name == &Symbol::new(env, "set_role")
        || name == &Symbol::new(env, "revoke_role")
        || name == &Symbol::new(env, "bump_epoch")
        || name == &Symbol::new(env, "freeze")
        || name == &Symbol::new(env, "unfreeze")
        || name == &Symbol::new(env, "upgrade")
        || name == &Symbol::new(env, "pin_to_wasm")
        || name == &Symbol::new(env, "set_beacon_epoch")
        || name == &Symbol::new(env, "allow_recipient")
        || name == &Symbol::new(env, "register_dept")
}

fn extract_amount(env: &Env, args: &Vec<soroban_sdk::Val>) -> i128 {
    // payout(to, amount, hash, beacon) → amount at index 1
    // transfer(from, to, amount) → amount at index 2
    if args.len() >= 3 {
        if let Ok(amount) = i128::try_from_val(env, &args.get(2).unwrap_or(args.get(0).unwrap())) {
            if args.len() == 3 {
                return amount;
            }
        }
    }
    if args.len() >= 2 {
        if let Ok(amount) = i128::try_from_val(env, &args.get(1).unwrap()) {
            return amount;
        }
    }
    panic_with_error!(env, Error::InvalidAmount);
}

fn extract_recipient(env: &Env, fn_name: &Symbol, args: &Vec<soroban_sdk::Val>) -> Address {
    if fn_name == &Symbol::new(env, "transfer") && args.len() >= 2 {
        if let Ok(muxed) = MuxedAddress::try_from_val(env, &args.get(1).unwrap()) {
            return muxed.address();
        }
        if let Ok(addr) = Address::try_from_val(env, &args.get(1).unwrap()) {
            return addr;
        }
    }
    if !args.is_empty() {
        if let Ok(muxed) = MuxedAddress::try_from_val(env, &args.get(0).unwrap()) {
            return muxed.address();
        }
        if let Ok(addr) = Address::try_from_val(env, &args.get(0).unwrap()) {
            return addr;
        }
    }
    panic_with_error!(env, Error::RecipientNotAllowed);
}

fn recipient_allowed(env: &Env, recipient: &Address) -> bool {
    let key = DataKey::Recipient(recipient.clone());
    if env.storage().persistent().has(&key) {
        bump_persistent(env, &key);
        env.storage().persistent().get(&key).unwrap_or(false)
    } else {
        false
    }
}

fn apply_window(env: &Env, policy: &mut RolePolicy, amount: i128) {
    let now = env.ledger().timestamp();
    if now < policy.window_start
        || now.saturating_sub(policy.window_start) >= policy.window_secs
    {
        policy.spent = 0;
        policy.window_start = now;
    }
    if amount > policy.max_per_tx {
        panic_with_error!(env, Error::CapExceeded);
    }
    let next = match policy.spent.checked_add(amount) {
        Some(v) => v,
        None => panic_with_error!(env, Error::Overflow),
    };
    if next > policy.window_cap {
        panic_with_error!(env, Error::WindowCapExceeded);
    }
    policy.spent = next;
}

fn inspect_context(env: &Env, policy: &RolePolicy, context: &Context) -> i128 {
    match context {
        Context::Contract(ctx) => {
            if is_admin_fn(&ctx.fn_name, env) {
                panic_with_error!(env, Error::PrivilegeEscalation);
            }
            let vault = env.current_contract_address();
            let is_self = ctx.contract == vault;
            let is_allowed_target = ctx.contract == policy.allowed_target;
            if !is_self && !is_allowed_target {
                panic_with_error!(env, Error::TargetNotAllowed);
            }
            if is_self {
                if ctx.fn_name != Symbol::new(env, "payout")
                    && ctx.fn_name != Symbol::new(env, "route_dept")
                {
                    panic_with_error!(env, Error::FnNotAllowed);
                }
            } else if ctx.fn_name != policy.allowed_fn {
                panic_with_error!(env, Error::FnNotAllowed);
            }
            let amount = extract_amount(env, &ctx.args);
            require_positive(env, amount);
            if ctx.fn_name == Symbol::new(env, "payout")
                || ctx.fn_name == Symbol::new(env, "transfer")
            {
                let recipient = extract_recipient(env, &ctx.fn_name, &ctx.args);
                if !recipient_allowed(env, &recipient) {
                    panic_with_error!(env, Error::RecipientNotAllowed);
                }
            }
            amount
        }
        Context::CreateContractHostFn(_) | Context::CreateContractWithCtorHostFn(_) => {
            panic_with_error!(env, Error::PrivilegeEscalation);
        }
    }
}

#[contractimpl]
impl CairnAccount {
    pub fn __constructor(
        env: Env,
        root_admin: Address,
        factory: Address,
        token: Address,
        beacon_epoch: u32,
    ) {
        if env.storage().instance().has(&DataKey::Config) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        let config = Config {
            root_admin,
            epoch: 1,
            frozen: false,
            factory,
            token,
            beacon_epoch,
        };
        save_config(&env, &config);
    }

    pub fn version(_env: Env) -> u32 {
        crate::SCHEMA_VERSION
    }

    pub fn config(env: Env) -> Config {
        load_config(&env)
    }

    pub fn wasm_hash(env: Env) -> BytesN<32> {
        bump_instance(&env);
        current_wasm_hash(&env)
    }

    pub fn set_role(
        env: Env,
        delegate: Address,
        role: u32,
        max_per_tx: i128,
        window_cap: i128,
        window_secs: u64,
        expires_at: u64,
        allowed_target: Address,
        allowed_fn: Symbol,
        expected_wasm_hash: BytesN<32>,
        beacon_epoch: u32,
    ) {
        let config = load_config(&env);
        config.root_admin.require_auth();
        require_positive(&env, max_per_tx);
        require_positive(&env, window_cap);
        if window_secs == 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let zero = BytesN::from_array(&env, &[0u8; 32]);
        if expected_wasm_hash == zero {
            panic_with_error!(&env, Error::UnpinnedDelegate);
        }
        let policy = RolePolicy {
            role,
            epoch: config.epoch,
            max_per_tx,
            window_cap,
            window_secs,
            spent: 0,
            window_start: env.ledger().timestamp(),
            expires_at,
            allowed_target,
            allowed_fn,
            expected_wasm_hash,
            beacon_epoch,
        };
        save_role(&env, &delegate, &policy);
    }

    pub fn revoke_role(env: Env, delegate: Address) {
        let config = load_config(&env);
        config.root_admin.require_auth();
        let key = DataKey::Role(delegate);
        if env.storage().persistent().has(&key) {
            env.storage().persistent().remove(&key);
        }
        bump_instance(&env);
    }

    pub fn bump_epoch(env: Env) -> u64 {
        let mut config = load_config(&env);
        config.root_admin.require_auth();
        config.epoch = match config.epoch.checked_add(1) {
            Some(v) => v,
            None => panic_with_error!(&env, Error::Overflow),
        };
        save_config(&env, &config);
        config.epoch
    }

    pub fn freeze(env: Env) {
        let mut config = load_config(&env);
        config.root_admin.require_auth();
        config.frozen = true;
        save_config(&env, &config);
    }

    pub fn unfreeze(env: Env) {
        let mut config = load_config(&env);
        config.root_admin.require_auth();
        config.frozen = false;
        save_config(&env, &config);
    }

    pub fn set_beacon_epoch(env: Env, beacon_epoch: u32) {
        let mut config = load_config(&env);
        config.factory.require_auth();
        config.beacon_epoch = beacon_epoch;
        save_config(&env, &config);
    }

    pub fn allow_recipient(env: Env, recipient: Address, allowed: bool) {
        let config = load_config(&env);
        config.root_admin.require_auth();
        let key = DataKey::Recipient(recipient);
        env.storage().persistent().set(&key, &allowed);
        bump_persistent(&env, &key);
    }

    pub fn register_dept(env: Env, dept_id: u64, label: Symbol) {
        let config = load_config(&env);
        config.root_admin.require_auth();
        let key = DataKey::Dept(dept_id);
        env.storage()
            .persistent()
            .set(&key, &DeptMeta { label });
        bump_persistent(&env, &key);
    }

    pub fn pin_to_wasm(env: Env) {
        let config = load_config(&env);
        config.root_admin.require_auth();
        let hash = current_wasm_hash(&env);
        env.deployer()
            .update_current_contract(soroban_sdk::ContractExecutable::Wasm(hash));
        bump_instance(&env);
    }

    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) {
        let config = load_config(&env);
        config.root_admin.require_auth();
        env.deployer()
            .update_current_contract(soroban_sdk::ContractExecutable::Wasm(new_wasm_hash));
    }

    /// CAP-84 department credit. Always checks `MuxedAddress::address()` before `id()`.
    pub fn route_dept(env: Env, from: Address, to_muxed: MuxedAddress, amount: i128) {
        let config = load_config(&env);
        require_positive(&env, amount);
        from.require_auth();
        let dest = to_muxed.address();
        if dest != env.current_contract_address() {
            panic_with_error!(&env, Error::MuxedAddressMismatch);
        }
        let dept_id = match to_muxed.id() {
            Some(id) => id,
            None => panic_with_error!(&env, Error::MuxedAddressMismatch),
        };
        let dept_key = DataKey::Dept(dept_id);
        if !env.storage().persistent().has(&dept_key) {
            panic_with_error!(&env, Error::MuxedAddressMismatch);
        }
        bump_persistent(&env, &dept_key);
        TokenClient::new(&env, &config.token).transfer(
            &from,
            MuxedAddress::from(env.current_contract_address()),
            &amount,
        );
    }

    pub fn payout(
        env: Env,
        to: Address,
        amount: i128,
        expected_wasm_hash: BytesN<32>,
        beacon_epoch: u32,
    ) {
        let config = load_config(&env);
        require_positive(&env, amount);
        let vault = env.current_contract_address();
        vault.require_auth_for_args(soroban_sdk::vec![
            &env,
            to.clone().into_val(&env),
            amount.into_val(&env),
            expected_wasm_hash.clone().into_val(&env),
            beacon_epoch.into_val(&env),
        ]);
        let live = current_wasm_hash(&env);
        if live != expected_wasm_hash {
            panic_with_error!(&env, Error::WasmHashMismatch);
        }
        if beacon_epoch != config.beacon_epoch {
            panic_with_error!(&env, Error::BeaconEpochMismatch);
        }
        if !recipient_allowed(&env, &to) {
            panic_with_error!(&env, Error::RecipientNotAllowed);
        }
        TokenClient::new(&env, &config.token).transfer(
            &vault,
            MuxedAddress::from(to),
            &amount,
        );
    }

    pub fn role(env: Env, delegate: Address) -> RolePolicy {
        load_role(&env, &delegate)
    }
}

#[contractimpl]
impl CustomAccountInterface for CairnAccount {
    type Signature = ();
    type Error = Error;

    fn __check_auth(
        env: Env,
        _signature_payload: Hash<32>,
        _signatures: (),
        auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let config = load_config(&env);
        if config.frozen {
            return Err(Error::VaultFrozen);
        }
        let delegates = env.custom_account().get_delegated_signers();
        if delegates.is_empty() {
            return Err(Error::NoDelegates);
        }
        let now = env.ledger().timestamp();
        for delegate in delegates.iter() {
            let key = DataKey::Role(delegate.clone());
            if !env.storage().persistent().has(&key) {
                return Err(Error::UnknownDelegate);
            }
            bump_persistent(&env, &key);
            let mut policy: RolePolicy = match env.storage().persistent().get(&key) {
                Some(p) => p,
                None => return Err(Error::UnknownDelegate),
            };
            if policy.epoch != config.epoch {
                return Err(Error::EpochRevoked);
            }
            if now > policy.expires_at {
                return Err(Error::SessionExpired);
            }
            let live = match env.current_contract_address().executable() {
                Some(Executable::Wasm(hash)) => hash,
                _ => return Err(Error::WasmHashMismatch),
            };
            if live != policy.expected_wasm_hash {
                return Err(Error::WasmHashMismatch);
            }
            if policy.beacon_epoch != config.beacon_epoch {
                return Err(Error::BeaconEpochMismatch);
            }
            let mut spent_this_auth: i128 = 0;
            for context in auth_contexts.iter() {
                let amount = inspect_context_result(&env, &policy, &context)?;
                spent_this_auth = match spent_this_auth.checked_add(amount) {
                    Some(v) => v,
                    None => return Err(Error::Overflow),
                };
            }
            if spent_this_auth > 0 {
                if spent_this_auth > policy.max_per_tx {
                    return Err(Error::CapExceeded);
                }
                if now < policy.window_start
                    || now.saturating_sub(policy.window_start) >= policy.window_secs
                {
                    policy.spent = 0;
                    policy.window_start = now;
                }
                let next = match policy.spent.checked_add(spent_this_auth) {
                    Some(v) => v,
                    None => return Err(Error::Overflow),
                };
                if next > policy.window_cap {
                    return Err(Error::WindowCapExceeded);
                }
                policy.spent = next;
                env.storage().persistent().set(&key, &policy);
                bump_persistent(&env, &key);
            }
            env.custom_account().delegate_auth(&delegate);
        }
        Ok(())
    }
}

fn inspect_context_result(env: &Env, policy: &RolePolicy, context: &Context) -> Result<i128, Error> {
    match context {
        Context::Contract(ctx) => {
            if is_admin_fn(&ctx.fn_name, env) {
                return Err(Error::PrivilegeEscalation);
            }
            let vault = env.current_contract_address();
            let is_self = ctx.contract == vault;
            let is_allowed_target = ctx.contract == policy.allowed_target;
            if !is_self && !is_allowed_target {
                return Err(Error::TargetNotAllowed);
            }
            if is_self {
                if ctx.fn_name != Symbol::new(env, "payout")
                    && ctx.fn_name != Symbol::new(env, "route_dept")
                {
                    return Err(Error::FnNotAllowed);
                }
            } else if ctx.fn_name != policy.allowed_fn {
                return Err(Error::FnNotAllowed);
            }
            let amount = match try_extract_amount(env, &ctx.args) {
                Some(a) if a > 0 => a,
                Some(_) => return Err(Error::InvalidAmount),
                None => return Err(Error::InvalidAmount),
            };
            if ctx.fn_name == Symbol::new(env, "payout")
                || ctx.fn_name == Symbol::new(env, "transfer")
            {
                match try_extract_recipient(env, &ctx.fn_name, &ctx.args) {
                    Some(recipient) => {
                        if !recipient_allowed(env, &recipient) {
                            return Err(Error::RecipientNotAllowed);
                        }
                    }
                    None => return Err(Error::RecipientNotAllowed),
                }
            }
            Ok(amount)
        }
        Context::CreateContractHostFn(_) | Context::CreateContractWithCtorHostFn(_) => {
            Err(Error::PrivilegeEscalation)
        }
    }
}

fn try_extract_amount(env: &Env, args: &Vec<soroban_sdk::Val>) -> Option<i128> {
    if args.len() == 3 {
        if let Some(v) = args.get(2) {
            if let Ok(amount) = i128::try_from_val(env, &v) {
                return Some(amount);
            }
        }
    }
    if args.len() >= 2 {
        if let Some(v) = args.get(1) {
            if let Ok(amount) = i128::try_from_val(env, &v) {
                return Some(amount);
            }
        }
    }
    None
}

fn try_extract_recipient(
    env: &Env,
    fn_name: &Symbol,
    args: &Vec<soroban_sdk::Val>,
) -> Option<Address> {
    let idx = if fn_name == &Symbol::new(env, "transfer") {
        1
    } else {
        0
    };
    let v = args.get(idx)?;
    if let Ok(muxed) = MuxedAddress::try_from_val(env, &v) {
        return Some(muxed.address());
    }
    Address::try_from_val(env, &v).ok()
}

// Silence unused helpers kept for clippy on non-test builds.
#[allow(dead_code)]
fn _keep_helpers(env: &Env, policy: &RolePolicy, config: &Config) {
    enforce_pin(env, policy, config);
    let mut p = policy.clone();
    apply_window(env, &mut p, 1);
    let _ = inspect_context;
}
