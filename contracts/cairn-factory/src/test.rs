#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger},
    Address, BytesN, Env, String, Symbol,
};
use std::path::PathBuf;

#[contract]
struct MockReflector;

#[contractimpl]
impl MockReflector {
    pub fn decimals(_env: Env) -> u32 {
        14
    }

    pub fn lastprice(
        env: Env,
        _asset: cairn_oracle_adapter::ReflectorAsset,
    ) -> Option<cairn_oracle_adapter::PriceData> {
        Some(cairn_oracle_adapter::PriceData {
            price: 100_000_000_000_000,
            timestamp: env.ledger().timestamp(),
        })
    }
}

fn load_wasm(name: &str) -> std::vec::Vec<u8> {
    let mut p = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    p.pop();
    p.pop();
    p.push("target/wasm32v1-none/release");
    p.push(name);
    std::fs::read(&p).unwrap_or_else(|e| panic!("missing {}: {}", p.display(), e))
}

fn upload(env: &Env, name: &str) -> BytesN<32> {
    let bytes = load_wasm(name);
    env.deployer().upload_contract_wasm(bytes.as_slice())
}

struct Fleet {
    env: Env,
    gov: Address,
    token_admin: Address,
    factory: CairnFactoryClient<'static>,
    factory_id: Address,
    compliance: Address,
    oracle: Address,
    token: Address,
    account_v1: BytesN<32>,
    account_v2: BytesN<32>,
    lien_v2: BytesN<32>,
}

fn setup_fleet() -> Fleet {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_798_721_200;
        l.sequence_number = 20;
        l.max_entry_ttl = 3_110_400;
        l.min_persistent_entry_ttl = 100;
    });
    let gov = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let compliance = env.register(cairn_rwa_compliance::CairnRwaCompliance, (&token_admin,));
    let token = env.register(
        cairn_rwa_token::CairnRwaToken,
        (
            String::from_str(&env, "Cairn T-Bill RWA"),
            String::from_str(&env, "CRWA"),
            &token_admin,
            &token_admin,
            &compliance,
            &compliance,
        ),
    );
    let reflector_id = env.register(MockReflector, ());
    let oracle = env.register(
        cairn_oracle_adapter::CairnOracleAdapter,
        (&token_admin, &reflector_id, &Symbol::new(&env, "USDC"), &900u64),
    );
    let account_v1 = upload(&env, "cairn_account.wasm");
    let account_v2 = upload(&env, "cairn_account_v2.wasm");
    let lien_v1 = upload(&env, "cairn_lien_v1.wasm");
    let lien_v2 = upload(&env, "cairn_lien.wasm");
    let factory_id = env.register(CairnFactory, (gov.clone(), account_v1.clone(), lien_v1));
    let factory = CairnFactoryClient::new(&env, &factory_id);
    Fleet {
        env,
        gov,
        token_admin,
        factory,
        factory_id,
        compliance,
        oracle,
        token,
        account_v1,
        account_v2,
        lien_v2,
    }
}

#[test]
fn factory_deploys_external_ref_vaults() {
    let f = setup_fleet();
    let admin = Address::generate(&f.env);
    let vault = f.factory.deploy_account(&admin, &f.token);
    let hash = f.factory.vault_executable(&vault);
    assert_eq!(hash, f.account_v1);
    let _ = f.factory_id;
}

#[test]
fn fleet_upgrade_moves_unpinned_vault() {
    let f = setup_fleet();
    let admin = Address::generate(&f.env);
    let vault = f.factory.deploy_account(&admin, &f.token);
    f.factory.upgrade_fleet(&f.account_v2, &f.lien_v2);
    let hash = f.factory.vault_executable(&vault);
    assert_eq!(hash, f.account_v2);
    assert_eq!(f.factory.beacon_epoch(), 2);
}

#[test]
fn pinned_vault_survives_fleet_upgrade() {
    let f = setup_fleet();
    let admin = Address::generate(&f.env);
    let vault = f.factory.deploy_account(&admin, &f.token);
    let account = cairn_account::CairnAccountClient::new(&f.env, &vault);
    account.pin_to_wasm();
    f.factory.mark_pinned(&vault);
    f.factory.upgrade_fleet(&f.account_v2, &f.lien_v2);
    let hash = f.factory.vault_executable(&vault);
    assert_eq!(hash, f.account_v1);
}

#[test]
fn cap86_v1_lien_survives_upgrade_to_v2() {
    let f = setup_fleet();
    let admin = Address::generate(&f.env);
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&f.env, &f.compliance);
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&f.env, &f.token);
    let lien = f.factory.deploy_lien(&admin, &f.token, &f.compliance, &f.oracle);
    token.grant_role(&lien, &cairn_rwa_token::MANAGER_ROLE, &f.token_admin);
    let v1 = cairn_lien_v1::CairnLienV1Client::new(&f.env, &lien);
    let borrower = Address::generate(&f.env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &1_000, &f.token_admin);
    let id = v1.pledge(&borrower, &400, &50, &None);
    assert_eq!(id, 1);
    f.factory.upgrade_fleet(&f.account_v2, &f.lien_v2);
    let v2 = cairn_lien::CairnLienClient::new(&f.env, &lien);
    let record = v2.get_lien(&1);
    assert_eq!(record.collateral_amount, 400);
    assert_eq!(record.max_ltv_bps, None);
    assert_eq!(record.legal_doc_hash, None);
    v2.repay(&borrower, &1);
    assert_eq!(token.frozen_balance(&borrower), 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #15)")]
fn attack7_stale_wasm_after_beacon_swap_blocked() {
    let f = setup_fleet();
    let admin = Address::generate(&f.env);
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&f.env, &f.compliance);
    let vault = f.factory.deploy_account(&admin, &f.token);
    let account = cairn_account::CairnAccountClient::new(&f.env, &vault);
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&f.env, &f.token);
    comp.set_verified(&vault, &true);
    token.mint(&vault, &1_000, &f.token_admin);
    let recipient = Address::generate(&f.env);
    comp.set_verified(&recipient, &true);
    account.allow_recipient(&recipient, &true);
    let hash_v1 = account.wasm_hash();
    assert_eq!(hash_v1, f.account_v1);
    f.factory.upgrade_fleet(&f.account_v2, &f.lien_v2);
    let hash_v2 = account.wasm_hash();
    assert_eq!(hash_v2, f.account_v2);
    account.payout(&recipient, &10, &hash_v1, &1u32);
}

#[test]
#[should_panic]
fn unauthorized_fleet_upgrade_blocked() {
    let f = setup_fleet();
    f.env.set_auths(&[]);
    f.factory.upgrade_fleet(&f.account_v2, &f.lien_v2);
}

#[test]
fn factory_ttl_hygiene() {
    let f = setup_fleet();
    let ttl = f.env.as_contract(&f.factory_id, || {
        use soroban_sdk::testutils::storage::Instance as _;
        f.env.storage().instance().get_ttl()
    });
    assert!(ttl > 0);
    let _ = load_wasm;
    let _ = f.gov;
}
