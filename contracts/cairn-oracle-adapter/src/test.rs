#![cfg(test)]

use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger as _},
    Env, Symbol,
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

    pub fn lastprice(env: Env, _asset: ReflectorAsset) -> Option<PriceData> {
        let price: i128 = env.storage().instance().get(&Symbol::new(&env, "p"))?;
        let timestamp: u64 = env.storage().instance().get(&Symbol::new(&env, "t"))?;
        Some(PriceData { price, timestamp })
    }
}

#[test]
fn normalizes_14_decimal_reflector_quote_to_7_decimals() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_798_721_200);

    let admin = Address::generate(&env);
    let reflector_id = env.register(MockReflector, ());
    let reflector = MockReflectorClient::new(&env, &reflector_id);
    reflector.set_quote(&99_976_943_605_692i128, &1_798_721_100u64);

    let adapter_id = env.register(
        CairnOracleAdapter,
        (&admin, &reflector_id, &Symbol::new(&env, "USDC"), &900u64),
    );
    let adapter = CairnOracleAdapterClient::new(&env, &adapter_id);

    let quote = adapter.require_fresh_price();
    assert_eq!(quote.price, 9_997_694);
    assert_eq!(quote.timestamp, 1_798_721_100);
}

#[test]
#[should_panic(expected = "Error(Contract, #9)")]
fn rejects_stale_reflector_quote() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_798_722_500);

    let admin = Address::generate(&env);
    let reflector_id = env.register(MockReflector, ());
    let reflector = MockReflectorClient::new(&env, &reflector_id);
    reflector.set_quote(&100_000_000_000_000i128, &1_798_721_100u64);

    let adapter_id = env.register(
        CairnOracleAdapter,
        (&admin, &reflector_id, &Symbol::new(&env, "USDC"), &900u64),
    );
    let adapter = CairnOracleAdapterClient::new(&env, &adapter_id);
    adapter.require_fresh_price();
}
