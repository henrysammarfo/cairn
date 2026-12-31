#![cfg(test)]

use super::*;
use cairn_interfaces::{LienRecordV1, LienRecordV2, LIEN_ACTIVE, PERSISTENT_BUMP_THRESHOLD};
use soroban_sdk::{
    contract, contractimpl,
    testutils::{storage::Persistent as _, Address as _, Ledger},
    Address, BytesN, Env, MuxedAddress, String, Symbol,
};

#[contract]
struct MockReflector;

#[contractimpl]
impl MockReflector {
    pub fn set_quote(env: Env, price: i128, timestamp: u64) {
        env.storage().instance().set(&Symbol::new(&env, "p"), &price);
        env.storage().instance().set(&Symbol::new(&env, "t"), &timestamp);
    }

    pub fn decimals(_env: Env) -> u32 {
        14
    }

    pub fn lastprice(
        env: Env,
        _asset: cairn_oracle_adapter::ReflectorAsset,
    ) -> Option<cairn_oracle_adapter::PriceData> {
        let price: i128 = env.storage().instance().get(&Symbol::new(&env, "p"))?;
        let timestamp: u64 = env.storage().instance().get(&Symbol::new(&env, "t"))?;
        Some(cairn_oracle_adapter::PriceData { price, timestamp })
    }
}

fn setup() -> (
    Env,
    Address,
    Address,
    CairnLienClient<'static>,
    cairn_rwa_token::CairnRwaTokenClient<'static>,
    cairn_rwa_compliance::CairnRwaComplianceClient<'static>,
    Address,
) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_798_721_200;
        l.sequence_number = 50;
        l.min_persistent_entry_ttl = 100;
        l.max_entry_ttl = 3_110_400;
    });
    let admin = Address::generate(&env);
    let comp_id = env.register(cairn_rwa_compliance::CairnRwaCompliance, (&admin,));
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&env, &comp_id);
    let token_id = env.register(
        cairn_rwa_token::CairnRwaToken,
        (
            String::from_str(&env, "Cairn T-Bill RWA"),
            String::from_str(&env, "CRWA"),
            &admin,
            &admin,
            &comp_id,
            &comp_id,
        ),
    );
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&env, &token_id);
    let reflector_id = env.register(MockReflector, ());
    let reflector = MockReflectorClient::new(&env, &reflector_id);
    reflector.set_quote(&100_000_000_000_000i128, &1_798_721_100u64); // $1.00
    let oracle_id = env.register(
        cairn_oracle_adapter::CairnOracleAdapter,
        (&admin, &reflector_id, &Symbol::new(&env, "USDC"), &300u64),
    );
    let factory = Address::generate(&env);
    let lien_id = env.register(
        CairnLien,
        (
            admin.clone(),
            token_id.clone(),
            comp_id,
            oracle_id,
            factory,
        ),
    );
    token.grant_role(&lien_id, &cairn_rwa_token::MANAGER_ROLE, &admin);
    let client = CairnLienClient::new(&env, &lien_id);
    (env, admin, token_id, client, token, comp, lien_id)
}

#[test]
fn pledge_freezes_partial_balance_unfrozen_stays_liquid() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    let dest = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    comp.set_verified(&dest, &true);
    token.mint(&borrower, &1_000, &admin);
    let id = client.pledge(&borrower, &600, &100, &None, &None, &None);
    assert_eq!(id, 1);
    assert_eq!(token.frozen_balance(&borrower), 600);
    assert_eq!(token.unfrozen_balance(&borrower), 400);
    token.transfer(&borrower, &MuxedAddress::from(dest.clone()), &400);
    assert_eq!(token.balance(&dest), 400);
    let lien = client.get_lien(&1);
    assert_eq!(lien.status, LIEN_ACTIVE);
    assert_eq!(lien.max_ltv_bps, None);
    assert_eq!(lien.legal_doc_hash, None);
}

#[test]
#[should_panic(expected = "Error(Contract, #303)")]
fn transfer_frozen_tranche_blocked() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    let dest = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    comp.set_verified(&dest, &true);
    token.mint(&borrower, &1_000, &admin);
    client.pledge(&borrower, &600, &100, &None, &None, &None);
    token.transfer(&borrower, &MuxedAddress::from(dest), &401);
}

#[test]
#[should_panic(expected = "Error(Contract, #7)")]
fn non_kyc_liquidator_blocked() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    let liquidator = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    // price $1.00 (10_000_000), collateral 1_000 -> value 1_000; borrow 900 -> LTV 90%
    client.pledge(&borrower, &1_000, &900, &None, &None, &None);
    client.liquidate(&liquidator, &1, &None);
}

#[test]
#[should_panic(expected = "Error(Contract, #9)")]
fn stale_oracle_blocks_pledge() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    env.ledger().with_mut(|l| l.timestamp = 1_798_721_100 + 301);
    client.pledge(&borrower, &600, &100, &None, &None, &None);
}

#[test]
#[should_panic(expected = "Error(Contract, #9)")]
fn healthy_loan_liquidation_blocked() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    let liquidator = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    comp.set_verified(&liquidator, &true);
    token.mint(&borrower, &1_000, &admin);
    client.pledge(&borrower, &1_000, &100, &None, &None, &None);
    client.liquidate(&liquidator, &1, &None);
}

#[test]
fn kyc_liquidator_can_close_underwater_lien() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    let liquidator = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    comp.set_verified(&liquidator, &true);
    token.mint(&borrower, &1_000, &admin);
    client.pledge(&borrower, &1_000, &900, &None, &None, &None);
    client.liquidate(&liquidator, &1, &None);
    assert_eq!(token.frozen_balance(&borrower), 0);
}

#[test]
fn v2_optional_fields_round_trip() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    let hash = BytesN::from_array(&env, &[7u8; 32]);
    client.pledge(
        &borrower,
        &500,
        &100,
        &Some(7_000),
        &Some(hash.clone()),
        &None,
    );
    let lien = client.get_lien(&1);
    assert_eq!(lien.max_ltv_bps, Some(7_000));
    assert_eq!(lien.legal_doc_hash, Some(hash));
}

#[test]
fn cap86_v1_map_reads_as_v2_with_none_fields() {
    let (env, _admin, token_id, _client, _token, _comp, lien_id) = setup();
    let borrower = Address::generate(&env);
    let v1 = LienRecordV1 {
        id: 9,
        borrower: borrower.clone(),
        collateral_token: token_id,
        collateral_amount: 100,
        frozen_amount: 100,
        borrowed_amount: 10,
        status: LIEN_ACTIVE,
        opened_at: 1_798_721_200,
    };
    env.as_contract(&lien_id, || {
        env.storage().persistent().set(&DataKey::Lien(9), &v1);
    });
    let loaded: LienRecordV2 = env.as_contract(&lien_id, || {
        env.storage().persistent().get(&DataKey::Lien(9)).unwrap()
    });
    assert_eq!(loaded.id, 9);
    assert_eq!(loaded.collateral_amount, 100);
    assert_eq!(loaded.max_ltv_bps, None);
    assert_eq!(loaded.legal_doc_hash, None);
}

#[test]
fn lien_ttl_extended() {
    let (env, admin, _token_id, client, token, comp, lien_id) = setup();
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    client.pledge(&borrower, &100, &10, &None, &None, &None);
    let ttl = env.as_contract(&lien_id, || {
        env.storage().persistent().get_ttl(&DataKey::Lien(1))
    });
    assert!(ttl >= PERSISTENT_BUMP_THRESHOLD);
}

#[test]
#[should_panic(expected = "Error(Contract, #3)")]
fn zero_pledge_blocked() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    client.pledge(&borrower, &0, &10, &None, &None, &None);
}

#[test]
#[should_panic(expected = "Error(Contract, #10)")]
fn stale_wasm_pin_blocks_pledge() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    let bad = BytesN::from_array(&env, &[3u8; 32]);
    client.pledge(&borrower, &100, &10, &None, &None, &Some(bad));
}

#[test]
fn repay_unfreezes_collateral() {
    let (env, admin, _token_id, client, token, comp, _) = setup();
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &admin);
    client.pledge(&borrower, &250, &50, &None, &None, &None);
    client.repay(&borrower, &1);
    assert_eq!(token.frozen_balance(&borrower), 0);
    assert_eq!(token.unfrozen_balance(&borrower), 1_000);
}
