use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, Env,
};

#[test]
fn v1_pledge_and_repay() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_700_000_000;
        l.sequence_number = 10;
        l.max_entry_ttl = 3_110_400;
    });
    let admin = Address::generate(&env);
    let token_id = env.register(cairn_rwa_token::CairnRwaToken, (admin.clone(), 300u64));
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&env, &token_id);
    token.set_price(&100, &1_700_000_000);
    let factory = Address::generate(&env);
    let lien_id = env.register(
        CairnLienV1,
        (admin, token_id.clone(), token_id.clone(), token_id, factory),
    );
    token.set_freeze_operator(&lien_id);
    let client = CairnLienV1Client::new(&env, &lien_id);
    let borrower = Address::generate(&env);
    token.mint(&borrower, &500);
    let id = client.pledge(&borrower, &200, &50, &None);
    assert_eq!(id, 1);
    assert_eq!(client.version(), 1);
    assert_eq!(token.frozen_balance(&borrower), 200);
    client.repay(&borrower, &1);
    assert_eq!(token.frozen_balance(&borrower), 0);
}
