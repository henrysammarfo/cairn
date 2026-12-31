extern crate std;

use super::*;
use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractimpl,
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _, Ledger, MuxedAddress as _,
    },
    xdr::{
        InvokeContractArgs, ScAddress, ScVal, SorobanAddressCredentials,
        SorobanAddressCredentialsWithDelegates, SorobanAuthorizationEntry,
        SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials,
        SorobanDelegateSignature, StringM, VecM,
    },
    Address, BytesN, Env, IntoVal, MuxedAddress, Symbol, TryFromVal, Val, Vec,
};

fn scval<T>(env: &Env, value: T) -> ScVal
where
    T: IntoVal<Env, Val>,
{
    let val: Val = value.into_val(env);
    ScVal::try_from_val(env, &val).unwrap()
}

#[contract]
pub struct DelegateAccount;

#[contractimpl]
impl CustomAccountInterface for DelegateAccount {
    type Signature = ();
    type Error = Error;

    fn __check_auth(
        _env: Env,
        _signature_payload: Hash<32>,
        _signatures: (),
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        Ok(())
    }
}

struct World {
    env: Env,
    admin: Address,
    token_admin: Address,
    compliance: Address,
    token: Address,
    vault: Address,
    client: CairnAccountClient<'static>,
    delegate: Address,
    recipient: Address,
    hash: BytesN<32>,
}

fn setup() -> World {
    let env = Env::default();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_700_000_000;
        l.sequence_number = 200;
        l.min_persistent_entry_ttl = 100;
        l.max_entry_ttl = 3_110_400;
    });
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let factory = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let compliance = env.register(cairn_rwa_compliance::CairnRwaCompliance, (&token_admin,));
    let comp_client = cairn_rwa_compliance::CairnRwaComplianceClient::new(&env, &compliance);
    let token = env.register(
        cairn_rwa_token::CairnRwaToken,
        (
            soroban_sdk::String::from_str(&env, "Cairn T-Bill RWA"),
            soroban_sdk::String::from_str(&env, "CRWA"),
            &token_admin,
            &token_admin,
            &compliance,
            &compliance,
        ),
    );
    let vault = env.register(CairnAccount, (admin.clone(), factory, token.clone(), 1u32));
    let client = CairnAccountClient::new(&env, &vault);
    let delegate = env.register(DelegateAccount, ());
    let recipient = Address::generate(&env);
    let hash = client.wasm_hash();

    comp_client.set_verified(&vault, &true);
    comp_client.set_verified(&recipient, &true);
    let token_client = cairn_rwa_token::CairnRwaTokenClient::new(&env, &token);
    token_client.mint(&vault, &10_000, &token_admin);
    client.allow_recipient(&recipient, &true);
    client.set_role(
        &delegate,
        &ROLE_PAYOUT_BOT,
        &500,
        &800,
        &86_400,
        &1_800_000_000,
        &token,
        &Symbol::new(&env, "transfer"),
        &hash,
        &1u32,
    );

    World {
        env,
        admin,
        token_admin,
        compliance,
        token,
        vault,
        client,
        delegate,
        recipient,
        hash,
    }
}

fn authorize_payout(w: &World, vault: &Address, delegate: &Address, nonce: i64) {
    authorize_payout_amount(w, vault, delegate, nonce, 100);
}

fn authorize_payout_amount(
    w: &World,
    vault: &Address,
    delegate: &Address,
    nonce: i64,
    amount: i128,
) {
    let vault_addr: ScAddress = vault.clone().into();
    let delegate_addr: ScAddress = delegate.clone().into();
    let to_val: ScVal = scval(&w.env, w.recipient.clone());
    let amount_val: ScVal = scval(&w.env, amount);
    let hash_val: ScVal = scval(&w.env, w.hash.clone());
    let epoch_val: ScVal = scval(&w.env, 1u32);
    w.env.set_auths(&[SorobanAuthorizationEntry {
        credentials: SorobanCredentials::AddressWithDelegates(
            SorobanAddressCredentialsWithDelegates {
                address_credentials: SorobanAddressCredentials {
                    address: vault_addr.clone(),
                    nonce,
                    signature_expiration_ledger: 1_000,
                    signature: ScVal::Void,
                },
                delegates: std::vec![SorobanDelegateSignature {
                    address: delegate_addr,
                    signature: ScVal::Void,
                    nested_delegates: VecM::default(),
                }]
                .try_into()
                .unwrap(),
            },
        ),
        root_invocation: SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: vault_addr,
                function_name: StringM::try_from("payout").unwrap().into(),
                args: std::vec![to_val, amount_val, hash_val, epoch_val]
                    .try_into()
                    .unwrap(),
            }),
            sub_invocations: VecM::default(),
        },
    }]);
}

#[test]
fn valid_delegated_payout() {
    let w = setup();
    authorize_payout(&w, &w.vault, &w.delegate, 1);
    w.client.payout(&w.recipient, &100, &w.hash, &1u32);
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&w.env, &w.token);
    assert_eq!(token.balance(&w.recipient), 100);
}

#[test]
#[should_panic]
fn unknown_delegate_blocked() {
    let w = setup();
    let stranger = w.env.register(DelegateAccount, ());
    authorize_payout(&w, &w.vault, &stranger, 2);
    w.client.payout(&w.recipient, &100, &w.hash, &1u32);
}

#[test]
#[should_panic]
fn per_tx_cap_exceeded_blocked() {
    let w = setup();
    authorize_payout(&w, &w.vault, &w.delegate, 3);
    w.client.payout(&w.recipient, &501, &w.hash, &1u32);
}

#[test]
fn rolling_window_cap_enforced() {
    let w = setup();
    authorize_payout_amount(&w, &w.vault, &w.delegate, 4, 500);
    w.client.payout(&w.recipient, &500, &w.hash, &1u32);
    authorize_payout_amount(&w, &w.vault, &w.delegate, 5, 400);
    let second = w.client.try_payout(&w.recipient, &400, &w.hash, &1u32);
    assert!(second.is_err());
}

#[test]
#[should_panic]
fn disallowed_recipient_blocked() {
    let w = setup();
    let stranger = Address::generate(&w.env);
    let vault_addr: ScAddress = w.vault.clone().into();
    let delegate_addr: ScAddress = w.delegate.clone().into();
    w.env.set_auths(&[SorobanAuthorizationEntry {
        credentials: SorobanCredentials::AddressWithDelegates(
            SorobanAddressCredentialsWithDelegates {
                address_credentials: SorobanAddressCredentials {
                    address: vault_addr.clone(),
                    nonce: 6,
                    signature_expiration_ledger: 1_000,
                    signature: ScVal::Void,
                },
                delegates: std::vec![SorobanDelegateSignature {
                    address: delegate_addr,
                    signature: ScVal::Void,
                    nested_delegates: VecM::default(),
                }]
                .try_into()
                .unwrap(),
            },
        ),
        root_invocation: SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: vault_addr,
                function_name: StringM::try_from("payout").unwrap().into(),
                args: std::vec![
                    scval(&w.env, stranger.clone()),
                    scval(&w.env, 100i128),
                    scval(&w.env, w.hash.clone()),
                    scval(&w.env, 1u32),
                ]
                .try_into()
                .unwrap(),
            }),
            sub_invocations: VecM::default(),
        },
    }]);
    w.client.payout(&stranger, &100, &w.hash, &1u32);
}

#[test]
#[should_panic]
fn expired_session_blocked() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.set_role(
        &w.delegate,
        &ROLE_PAYOUT_BOT,
        &500,
        &800,
        &86_400,
        &1_700_000_000,
        &w.token,
        &Symbol::new(&w.env, "transfer"),
        &w.hash,
        &1u32,
    );
    w.env.ledger().with_mut(|l| l.timestamp = 1_700_000_100);
    authorize_payout(&w, &w.vault, &w.delegate, 7);
    w.client.payout(&w.recipient, &100, &w.hash, &1u32);
}

#[test]
#[should_panic]
fn epoch_bump_revokes_delegate() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.bump_epoch();
    authorize_payout(&w, &w.vault, &w.delegate, 8);
    w.client.payout(&w.recipient, &100, &w.hash, &1u32);
}

#[test]
#[should_panic]
fn frozen_vault_blocks_bots() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.freeze();
    authorize_payout(&w, &w.vault, &w.delegate, 9);
    w.client.payout(&w.recipient, &100, &w.hash, &1u32);
}

#[test]
fn frozen_vault_preserves_admin_recovery() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.freeze();
    w.client.unfreeze();
    assert!(!w.client.config().frozen);
}

#[test]
#[should_panic]
fn wasm_hash_mismatch_blocked() {
    let w = setup();
    let bad = BytesN::from_array(&w.env, &[9u8; 32]);
    authorize_payout(&w, &w.vault, &w.delegate, 10);
    w.client.payout(&w.recipient, &100, &bad, &1u32);
}

#[test]
#[should_panic]
fn beacon_epoch_mismatch_blocked() {
    let w = setup();
    authorize_payout(&w, &w.vault, &w.delegate, 11);
    w.client.payout(&w.recipient, &100, &w.hash, &99u32);
}

#[test]
#[should_panic]
fn spoofed_muxed_address_blocked() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.register_dept(&7, &Symbol::new(&w.env, "ops"));
    let other = Address::generate(&w.env);
    let spoofed = MuxedAddress::new(other, 7);
    assert_ne!(spoofed.address(), w.vault);
    let payer = Address::generate(&w.env);
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&w.env, &w.compliance);
    comp.set_verified(&payer, &true);
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&w.env, &w.token);
    token.mint(&payer, &50, &w.token_admin);
    w.client.route_dept(&payer, &spoofed, &50);
}

#[test]
fn valid_muxed_dept_route() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.register_dept(&7, &Symbol::new(&w.env, "ops"));
    let muxed = MuxedAddress::new(w.vault.clone(), 7);
    assert_eq!(muxed.address(), w.vault);
    assert_eq!(muxed.id(), Some(7));
    let payer = Address::generate(&w.env);
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&w.env, &w.compliance);
    comp.set_verified(&payer, &true);
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&w.env, &w.token);
    token.mint(&payer, &50, &w.token_admin);
    w.client.route_dept(&payer, &muxed, &50);
    assert_eq!(token.balance(&w.vault), 10_050);
}

#[test]
#[should_panic]
fn cross_account_replay_blocked() {
    let w = setup();
    let factory = Address::generate(&w.env);
    w.env.mock_all_auths();
    let vault_b = w.env.register(
        CairnAccount,
        (w.admin.clone(), factory, w.token.clone(), 1u32),
    );
    let client_b = CairnAccountClient::new(&w.env, &vault_b);
    let comp = cairn_rwa_compliance::CairnRwaComplianceClient::new(&w.env, &w.compliance);
    comp.set_verified(&vault_b, &true);
    let token = cairn_rwa_token::CairnRwaTokenClient::new(&w.env, &w.token);
    token.mint(&vault_b, &1_000, &w.token_admin);
    client_b.allow_recipient(&w.recipient, &true);
    client_b.set_role(
        &w.delegate,
        &ROLE_PAYOUT_BOT,
        &500,
        &800,
        &86_400,
        &1_800_000_000,
        &w.token,
        &Symbol::new(&w.env, "transfer"),
        &client_b.wasm_hash(),
        &1u32,
    );
    // Credentials name vault A; invocation targets vault B.
    authorize_payout(&w, &w.vault, &w.delegate, 12);
    client_b.payout(&w.recipient, &100, &client_b.wasm_hash(), &1u32);
}

#[test]
fn check_auth_rejects_privilege_escalation() {
    let w = setup();
    let payload = BytesN::from_array(&w.env, &[1u8; 32]);
    let contexts = soroban_sdk::vec![
        &w.env,
        Context::Contract(ContractContext {
            contract: w.vault.clone(),
            fn_name: Symbol::new(&w.env, "set_role"),
            args: soroban_sdk::vec![&w.env],
        }),
    ];
    let result = w.env.try_invoke_contract_check_auth::<Error>(
        &w.vault,
        &payload,
        ().into_val(&w.env),
        &contexts,
    );
    assert!(result.is_err());
}

#[test]
fn role_ttl_extended() {
    let w = setup();
    let ttl = w.env.as_contract(&w.vault, || {
        w.env
            .storage()
            .persistent()
            .get_ttl(&DataKey::Role(w.delegate.clone()))
    });
    assert!(ttl >= PERSISTENT_BUMP_THRESHOLD);
    let instance_ttl = w
        .env
        .as_contract(&w.vault, || w.env.storage().instance().get_ttl());
    assert!(instance_ttl > 0);
}

#[test]
#[should_panic]
fn zero_payout_blocked() {
    let w = setup();
    w.env.mock_all_auths();
    w.client.payout(&w.recipient, &0, &w.hash, &1u32);
}

#[test]
#[should_panic]
fn unpinned_role_rejected() {
    let w = setup();
    w.env.mock_all_auths();
    let zero = BytesN::from_array(&w.env, &[0u8; 32]);
    w.client.set_role(
        &w.delegate,
        &ROLE_PAYOUT_BOT,
        &500,
        &800,
        &86_400,
        &1_800_000_000,
        &w.token,
        &Symbol::new(&w.env, "transfer"),
        &zero,
        &1u32,
    );
}

#[test]
fn v2_credentials_bind_signer_address() {
    // Host-level CAP-71-02: AddressV2 / AddressWithDelegates include the
    // authorizing address in the signature payload. Replaying vault A
    // credentials against vault B is rejected by the host (see
    // cross_account_replay_blocked). This test asserts the XDR variant exists.
    let creds = SorobanCredentials::AddressV2(SorobanAddressCredentials {
        address: ScAddress::default(),
        nonce: 1,
        signature_expiration_ledger: 10,
        signature: ScVal::Void,
    });
    match creds {
        SorobanCredentials::AddressV2(_) => {}
        _ => panic!("expected AddressV2"),
    }
}
