#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _},
    token::TokenClient,
    Address, Env, MuxedAddress, String,
};

fn setup() -> (
    Env,
    Address,
    CairnRwaTokenClient<'static>,
    cairn_rwa_compliance::CairnRwaComplianceClient<'static>,
    Address,
) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_798_721_200;
        l.sequence_number = 100;
        l.min_persistent_entry_ttl = 100;
        l.max_entry_ttl = 3_110_400;
    });
    let admin = Address::generate(&env);
    let comp_id = env.register(cairn_rwa_compliance::CairnRwaCompliance, (&admin,));
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&env, &comp_id);
    let token_id = env.register(
        CairnRwaToken,
        (
            String::from_str(&env, "Cairn T-Bill RWA"),
            String::from_str(&env, "CRWA"),
            &admin,
            &admin,
            &comp_id,
            &comp_id,
        ),
    );
    let client = CairnRwaTokenClient::new(&env, &token_id);
    (env, admin, client, comp, token_id)
}

#[test]
fn mint_and_transfer_unfrozen() {
    let (env, admin, client, comp, _) = setup();
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    comp.set_verified(&alice, &true);
    comp.set_verified(&bob, &true);
    client.mint(&alice, &1_000, &admin);
    assert_eq!(client.balance(&alice), 1_000);
    assert_eq!(client.total_supply(), 1_000);
    client.transfer(&alice, &MuxedAddress::from(bob.clone()), &400);
    assert_eq!(client.balance(&alice), 600);
    assert_eq!(client.balance(&bob), 400);
}

#[test]
fn frozen_tranche_blocks_transfer_while_unfrozen_moves() {
    let (env, admin, client, comp, _) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    let operator = Address::generate(&env);
    comp.set_verified(&holder, &true);
    comp.set_verified(&dest, &true);
    client.grant_role(&operator, &MANAGER_ROLE, &admin);
    client.mint(&holder, &1_000, &admin);
    client.freeze_partial_tokens(&holder, &600, &operator);
    assert_eq!(client.get_frozen_tokens(&holder), 600);
    assert_eq!(client.frozen_balance(&holder), 600);
    assert_eq!(client.unfrozen_balance(&holder), 400);
    client.transfer(&holder, &MuxedAddress::from(dest.clone()), &400);
    assert_eq!(client.balance(&holder), 600);
    assert_eq!(client.balance(&dest), 400);
}

#[test]
#[should_panic(expected = "Error(Contract, #303)")]
fn transfer_frozen_tranche_blocked() {
    let (env, admin, client, comp, _) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    comp.set_verified(&holder, &true);
    comp.set_verified(&dest, &true);
    client.mint(&holder, &1_000, &admin);
    client.freeze_partial_tokens(&holder, &600, &admin);
    client.transfer(&holder, &MuxedAddress::from(dest), &401);
}

#[test]
#[should_panic(expected = "Error(Contract, #304)")]
fn transfer_to_unverified_identity_blocked() {
    let (env, admin, client, comp, _) = setup();
    let holder = Address::generate(&env);
    let unverified = Address::generate(&env);
    comp.set_verified(&holder, &true);
    client.mint(&holder, &1_000, &admin);
    client.transfer(&holder, &MuxedAddress::from(unverified), &100);
}

#[test]
fn token_client_sep41_balance() {
    let (env, admin, client, comp, token_id) = setup();
    let holder = Address::generate(&env);
    comp.set_verified(&holder, &true);
    client.mint(&holder, &500, &admin);
    let sep41 = TokenClient::new(&env, &token_id);
    assert_eq!(sep41.balance(&holder), 500);
}
