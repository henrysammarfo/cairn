#![cfg(test)]

use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger},
    Address, Env, String, Symbol,
};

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
            price: 100_000_000_000_000, // $1.00 (14 decimals)
            timestamp: env.ledger().timestamp(),
        })
    }
}

#[test]
fn v1_pledge_and_repay() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_798_721_200;
        l.sequence_number = 10;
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
    let oracle_id = env.register(
        cairn_oracle_adapter::CairnOracleAdapter,
        (&admin, &reflector_id, &Symbol::new(&env, "USDC"), &900u64),
    );
    let factory = Address::generate(&env);
    let lien_id = env.register(
        CairnLienV1,
        (
            admin.clone(),
            token_id.clone(),
            comp_id,
            oracle_id,
            factory,
        ),
    );
    token.grant_role(&lien_id, &cairn_rwa_token::MANAGER_ROLE, &admin);
    let client = CairnLienV1Client::new(&env, &lien_id);
    let borrower = Address::generate(&env);
    comp.set_verified(&borrower, &true);
    token.mint(&borrower, &500, &admin);
    let id = client.pledge(&borrower, &200, &50, &None);
    assert_eq!(id, 1);
    assert_eq!(client.version(), 1);
    assert_eq!(token.frozen_balance(&borrower), 200);
    client.repay(&borrower, &1);
    assert_eq!(token.frozen_balance(&borrower), 0);
}
