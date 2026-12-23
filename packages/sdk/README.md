# `@cairn/sdk`

Reusable TypeScript helpers for Cairn on Stellar Protocol 30.

```ts
import {
  pinDelegatedCall,
  delegatedPayout,
  decodeContractError,
  simulateAllAttacks,
} from "@cairn/sdk";
```

- `pinDelegatedCall` rejects a zero WASM hash and returns the pin pair used by `payout` and `set_role`.
- `delegatedPayout` builds a CAP-71-01/02 payout with the WASM hash and beacon epoch bound into the signed args.
- `decodeContractError` maps `Error(Contract, #N)` to a contract-specific name and one-line explanation.
- `simulateAttack` / `simulateAllAttacks` name all 7 lab attacks. Day 1 returns the local specification and the Rust test that already proves each guard. Live Testnet submission is Day 2.

Read-only verifier (fails closed):

```bash
pnpm verify
```
