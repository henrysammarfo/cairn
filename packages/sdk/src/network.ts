/** Stellar Testnet is the only network Cairn targets in this hackathon build. */
export const CAIRN_NETWORK = "testnet" as const;

export const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export const STELLAR_EXPERT_TESTNET = "https://stellar.expert/explorer/testnet";

export function assertTestnetPassphrase(passphrase: string): void {
  if (passphrase !== TESTNET_PASSPHRASE) {
    throw new Error(
      `Cairn refuses network passphrase ${JSON.stringify(passphrase)}. Pin Testnet: ${TESTNET_PASSPHRASE}`,
    );
  }
}
