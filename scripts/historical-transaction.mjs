// Stellar RPC keeps only recent transactions. Horizon retains older Testnet history.
export async function getHistoricalTransaction(hash, fromRpc) {
  const tx = await fromRpc(hash);
  if (tx?.status !== "NOT_FOUND") return tx;
  const res = await fetch(`https://horizon-testnet.stellar.org/transactions/${encodeURIComponent(hash)}`);
  if (res.status === 404) return { status: "NOT_FOUND" };
  if (!res.ok) throw new Error(`Horizon HTTP ${res.status} while checking transaction ${hash}`);
  const history = await res.json();
  if (
    history.hash !== hash ||
    typeof history.successful !== "boolean" ||
    typeof history.ledger !== "number"
  ) {
    throw new Error(`Horizon returned an invalid transaction record for ${hash}`);
  }
  return {
    status: history.successful ? "SUCCESS" : "FAILED",
    ledger: history.ledger,
  };
}
