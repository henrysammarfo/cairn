use super::*;
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _, Ledger, MuxedAddress as _,
    },
    token::TokenClient,
    Address, Env, MuxedAddress,
};

fn setup() -> (Env, Address, CairnRwaTokenClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_700_000_000;
        l.sequence_number = 100;
        l.min_persistent_entry_ttl = 100;
        l.min_temp_entry_ttl = 100;
        l.max_entry_ttl = 3_110_400;
    });
    let admin = Address::generate(&env);
    let id = env.register(CairnRwaToken, (admin.clone(), 300u64));
    let client = CairnRwaTokenClient::new(&env, &id);
    (env, admin, client, id)
}

#[test]
fn mint_and_transfer_unfrozen() {
    let (env, _admin, client, _) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    client.mint(&holder, &1_000);
    client.transfer(&holder, MuxedAddress::from(dest.clone()), &400);
    assert_eq!(client.balance(&holder), 600);
    assert_eq!(client.balance(&dest), 400);
}

#[test]
fn frozen_tranche_blocks_transfer_while_unfrozen_moves() {
    let (env, _admin, client, token_id) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    let operator = Address::generate(&env);
    client.mint(&holder, &1_000);
    client.set_freeze_operator(&operator);
    env.mock_all_auths();
    // operator auth is mocked
    client.freeze_partial(&holder, &600);
    assert_eq!(client.frozen_balance(&holder), 600);
    assert_eq!(client.unfrozen_balance(&holder), 400);
    client.transfer(&holder, MuxedAddress::from(dest.clone()), &400);
    assert_eq!(client.balance(&holder), 600);
    assert_eq!(client.balance(&dest), 400);
    let _ = token_id;
}

#[test]
#[should_panic(expected = "Error(Contract, #4)")]
fn transfer_frozen_tranche_blocked() {
    let (env, _admin, client, _) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    let operator = Address::generate(&env);
    client.mint(&holder, &1_000);
    client.set_freeze_operator(&operator);
    client.freeze_partial(&holder, &600);
    client.transfer(&holder, MuxedAddress::from(dest), &401);
}

#[test]
#[should_panic(expected = "Error(Contract, #3)")]
fn zero_amount_mint_blocked() {
    let (env, _admin, client, _) = setup();
    let holder = Address::generate(&env);
    client.mint(&holder, &0);
}

#[test]
#[should_panic(expected = "Error(Contract, #3)")]
fn negative_amount_transfer_blocked() {
    let (env, _admin, client, _) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    client.mint(&holder, &10);
    client.transfer(&holder, MuxedAddress::from(dest), &-1);
}

#[test]
fn muxed_transfer_checks_address_before_id() {
    let (env, _admin, client, _) = setup();
    let holder = Address::generate(&env);
    let dest = Address::generate(&env);
    client.mint(&holder, &50);
    let muxed = MuxedAddress::new(dest.clone(), 42);
    assert_eq!(muxed.address(), dest);
    assert_eq!(muxed.id(), Some(42));
    client.transfer(&holder, &muxed, &50);
    assert_eq!(client.balance(&dest), 50);
}

#[test]
fn identity_and_oracle_round_trip() {
    let (env, _admin, client, _) = setup();
    let user = Address::generate(&env);
    assert!(!client.is_verified(&user));
    client.set_verified(&user, &true);
    assert!(client.is_verified(&user));
    client.set_price(&100, &1_700_000_000);
    let quote = client.require_fresh_price();
    assert_eq!(quote.price, 100);
}

#[test]
#[should_panic(expected = "Error(Contract, #9)")]
fn stale_oracle_blocked() {
    let (env, _admin, client, _) = setup();
    client.set_price(&100, &1_700_000_000);
    env.ledger().with_mut(|l| l.timestamp = 1_700_000_000 + 301);
    client.require_fresh_price();
}

#[test]
fn persistent_ttl_extended_on_balance_write() {
    let (env, _admin, client, token_id) = setup();
    let holder = Address::generate(&env);
    client.mint(&holder, &25);
    let ttl = env.as_contract(&token_id, || {
        env.storage()
            .persistent()
            .get_ttl(&DataKey::Balance(holder.clone()))
    });
    assert!(ttl >= PERSISTENT_BUMP_THRESHOLD);
}

#[test]
fn instance_ttl_extended() {
    let (env, _admin, client, token_id) = setup();
    let _ = client.decimals();
    let ttl = env.as_contract(&token_id, || env.storage().instance().get_ttl());
    assert!(ttl > 0);
}

#[test]
fn token_client_sep41_balance() {
    let (env, _admin, client, token_id) = setup();
    let holder = Address::generate(&env);
    client.mint(&holder, &9);
    let token = TokenClient::new(&env, &token_id);
    assert_eq!(token.balance(&holder), 9);
    assert_eq!(client.symbol(), String::from_str(&env, "tTBILL"));
}
