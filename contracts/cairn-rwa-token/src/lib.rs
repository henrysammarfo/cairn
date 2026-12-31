#![no_std]

//! Cairn RWA Collateral Token built on OpenZeppelin stellar-contracts v0.9.0-rc.2 (SEP-57 RWA).
//! Uses OpenZeppelin's native RWA partial freeze, identity verification, compliance hooks,
//! Pausable, and AccessControl traits directly.

use cairn_interfaces::{INSTANCE_BUMP_AMOUNT, INSTANCE_BUMP_THRESHOLD};
use soroban_sdk::{
    contract, contractimpl, symbol_short, Address, Env, MuxedAddress, String, Symbol, Vec,
};
use stellar_access::access_control::{self as access_control, AccessControl};
use stellar_contract_utils::pausable::{self as pausable, Pausable};
use stellar_macros::{only_admin, only_role};
use stellar_tokens::{
    fungible::{total_supply::FungibleTotalSupply, Base, Compose, FungibleToken},
    rwa::{RWAToken, RWA},
};

pub const MANAGER_ROLE: Symbol = symbol_short!("manager");

#[contract]
pub struct CairnRwaToken;

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

#[contractimpl]
impl CairnRwaToken {
    pub fn __constructor(
        e: &Env,
        name: String,
        symbol: String,
        admin: Address,
        manager: Address,
        compliance: Address,
        identity_verifier: Address,
    ) {
        Base::set_metadata(e, 7, name, symbol);
        access_control::set_admin(e, &admin);
        access_control::grant_role_no_auth(e, &manager, &MANAGER_ROLE, &admin);
        RWA::set_compliance(e, &compliance);
        RWA::set_identity_verifier(e, &identity_verifier);
        bump_instance(e);
    }

    /// Convenience read-only alias for OpenZeppelin's native RWA::get_frozen_tokens.
    pub fn frozen_balance(e: &Env, id: Address) -> i128 {
        bump_instance(e);
        RWA::get_frozen_tokens(e, &id)
    }

    /// Convenience read-only alias for OpenZeppelin's native RWA::get_free_tokens.
    pub fn unfrozen_balance(e: &Env, id: Address) -> i128 {
        bump_instance(e);
        RWA::get_free_tokens(e, &id)
    }
}

#[contractimpl(contracttrait)]
impl Pausable for CairnRwaToken {
    #[only_admin]
    fn pause(e: &Env, _caller: Address) {
        pausable::pause(e);
    }

    #[only_admin]
    fn unpause(e: &Env, _caller: Address) {
        pausable::unpause(e);
    }
}

#[contractimpl(contracttrait)]
impl FungibleToken for CairnRwaToken {
    type ContractType = Compose<(RWA,)>;

    /// CAP-84 omnibus custody transfer: validates identity & compliance on to.address()
    /// before attributing any muxed sub-account to.id(), then delegates to OpenZeppelin RWA::transfer.
    fn transfer(e: &Env, from: Address, to: MuxedAddress, amount: i128) {
        let _base_dest = to.address();
        let _muxed_id = to.id();
        bump_instance(e);
        RWA::transfer(e, &from, &to, amount);
    }
}

#[contractimpl(contracttrait)]
impl FungibleTotalSupply for CairnRwaToken {}

#[contractimpl(contracttrait)]
impl RWAToken for CairnRwaToken {
    #[only_role(operator, "manager")]
    fn forced_transfer(e: &Env, from: Address, to: Address, amount: i128, operator: Address) {
        RWA::forced_transfer(e, &from, &to, amount);
    }

    #[only_role(operator, "manager")]
    fn mint(e: &Env, to: Address, amount: i128, operator: Address) {
        <Self as FungibleToken>::ContractType::mint(e, &to, amount);
        bump_instance(e);
    }

    #[only_role(operator, "manager")]
    fn burn(e: &Env, user_address: Address, amount: i128, operator: Address) {
        RWA::burn(e, &user_address, amount);
    }

    #[only_role(operator, "manager")]
    fn recover_balance(
        e: &Env,
        old_account: Address,
        new_account: Address,
        operator: Address,
    ) -> bool {
        RWA::recover_balance(e, &old_account, &new_account)
    }

    #[only_role(operator, "manager")]
    fn set_address_frozen(e: &Env, user_address: Address, freeze: bool, operator: Address) {
        RWA::set_address_frozen(e, &user_address, freeze);
    }

    #[only_role(operator, "manager")]
    fn freeze_partial_tokens(e: &Env, user_address: Address, amount: i128, operator: Address) {
        RWA::freeze_partial_tokens(e, &user_address, amount);
        bump_instance(e);
    }

    #[only_role(operator, "manager")]
    fn unfreeze_partial_tokens(e: &Env, user_address: Address, amount: i128, operator: Address) {
        RWA::unfreeze_partial_tokens(e, &user_address, amount);
        bump_instance(e);
    }

    #[only_role(operator, "manager")]
    fn batch_forced_transfer(
        e: &Env,
        from_list: Vec<Address>,
        to_list: Vec<Address>,
        amounts: Vec<i128>,
        operator: Address,
    ) {
        RWA::batch_forced_transfer(e, &from_list, &to_list, &amounts);
    }

    #[only_role(operator, "manager")]
    fn batch_mint(e: &Env, to_list: Vec<Address>, amounts: Vec<i128>, operator: Address) {
        <Self as FungibleToken>::ContractType::batch_mint(e, &to_list, &amounts);
    }

    #[only_role(operator, "manager")]
    fn batch_burn(e: &Env, user_addresses: Vec<Address>, amounts: Vec<i128>, operator: Address) {
        RWA::batch_burn(e, &user_addresses, &amounts);
    }

    #[only_role(operator, "manager")]
    fn batch_set_address_frozen(
        e: &Env,
        user_addresses: Vec<Address>,
        freeze_list: Vec<bool>,
        operator: Address,
    ) {
        RWA::batch_set_address_frozen(e, &user_addresses, &freeze_list);
    }

    #[only_role(operator, "manager")]
    fn batch_freeze_partial_tokens(
        e: &Env,
        user_addresses: Vec<Address>,
        amounts: Vec<i128>,
        operator: Address,
    ) {
        RWA::batch_freeze_partial_tokens(e, &user_addresses, &amounts);
    }

    #[only_role(operator, "manager")]
    fn batch_unfreeze_partial_tokens(
        e: &Env,
        user_addresses: Vec<Address>,
        amounts: Vec<i128>,
        operator: Address,
    ) {
        RWA::batch_unfreeze_partial_tokens(e, &user_addresses, &amounts);
    }

    #[only_role(operator, "manager")]
    fn set_compliance(e: &Env, compliance: Address, operator: Address) {
        RWA::set_compliance(e, &compliance);
    }

    #[only_role(operator, "manager")]
    fn set_identity_verifier(e: &Env, identity_verifier: Address, operator: Address) {
        RWA::set_identity_verifier(e, &identity_verifier);
    }
}

#[contractimpl(contracttrait)]
impl AccessControl for CairnRwaToken {}

#[cfg(test)]
mod test;
