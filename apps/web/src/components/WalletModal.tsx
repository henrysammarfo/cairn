import { useEffect, useState } from "react";
import { Icon } from "./Icons";
import { useWallet } from "../lib/wallet";
import { shortHash } from "../data/testnet";
import { useToast } from "./Toast";

export function WalletModal() {
  const {
    account,
    walletName,
    wallets,
    detecting,
    connectingId,
    modalOpen,
    error,
    closeModal,
    refreshWallets,
    connect,
    disconnect,
  } = useWallet();
  const [copied, setCopied] = useState(false);
  const { push } = useToast();

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [modalOpen, closeModal]);

  if (!modalOpen) return null;

  const detectedCount = wallets.filter((w) => w.presence === "extension").length;

  const copyAddress = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.walletAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <div
      className="modal-root"
      role="dialog"
      aria-modal="true"
      aria-label="Connect Stellar wallet"
    >
      <div className="modal-backdrop" onClick={closeModal} />
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2 className="modal-title">{account ? "Wallet connected" : "Connect a wallet"}</h2>
            <p className="modal-sub">
              {account
                ? "Signed in on Stellar Testnet with a secure session cookie."
                : detecting
                  ? "Checking installed Stellar wallets…"
                  : detectedCount > 0
                    ? `${detectedCount} installed extension${detectedCount === 1 ? "" : "s"} detected in your browser.`
                    : "Choose any Stellar wallet to sign in and run live actions."}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={closeModal} aria-label="Close wallet dialog">
            <Icon name="x" size={18} />
          </button>
        </div>

        {account ? (
          <div className="modal-connected">
            <div className="modal-connected-row">
              <div className="modal-connected-id">
                <span className="pill accent">{walletName || "Stellar Wallet"}</span>
                <span className="pill">Testnet</span>
              </div>
              <div className="modal-address-row">
                <code className="mono">{shortHash(account.walletAddress, 10, 8)}</code>
                <button type="button" className="btn ghost xs" onClick={copyAddress}>
                  <Icon name={copied ? "check" : "copy"} size={13} />
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            <div className="modal-connected-actions">
              <button type="button" className="btn ghost sm" onClick={closeModal}>
                Done
              </button>
              <button type="button" className="btn bad sm" onClick={() => {
                  void disconnect().then(() => push("info", "Wallet disconnected."));
                }}>
                <Icon name="logOut" size={14} />
                <span>Disconnect</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div className="modal-error" role="alert">
                <Icon name="alertCircle" size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="wallet-list">
              {wallets.map((w) => {
                const isBusy = connectingId === w.id;
                return (
                  <div key={w.id} className={`wallet-row ${w.presence === "extension" ? "is-detected" : ""}`}>
                    <button
                      type="button"
                      className="wallet-row-btn"
                      onClick={() => {
                          void connect(w.id).then((res) => {
                            if (res) push("ok", `Signed in with ${w.name}.`);
                          });
                        }}
                      disabled={Boolean(connectingId)}
                    >
                      <span className="wallet-avatar" aria-hidden="true">
                        {w.icon ? (
                          <img src={w.icon} alt="" width={24} height={24} />
                        ) : (
                          <Icon name="wallet" size={16} />
                        )}
                      </span>
                      <span className="wallet-meta">
                        <span className="wallet-name">{w.name}</span>
                        {w.subtitle && <span className="wallet-sub">{w.subtitle}</span>}
                      </span>
                      <span className="wallet-status">
                        {isBusy ? (
                          <span className="pill">Connecting…</span>
                        ) : w.presence === "extension" ? (
                          <span className="pill accent">Detected</span>
                        ) : w.presence === "web" ? (
                          <span className="pill wallet-web-pill">Web</span>
                        ) : (
                          <span className="wallet-kind">Install</span>
                        )}
                      </span>
                    </button>
                    {(w.presence === "none") && (
                      <a
                        href={w.url}
                        target="_blank"
                        rel="noreferrer"
                        className="wallet-ext-link"
                        title={`Get ${w.name}`}
                        aria-label={`Get ${w.name}`}
                      >
                        <Icon name="arrowUpRight" size={14} />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="modal-foot">
              <div className="modal-foot-notes">
                <span className="modal-foot-note">
                  No extension? Use Albedo in your browser. AI agents &amp; terminals: run <code>pnpm e2e:live</code>.
                </span>
                <span className="modal-foot-note modal-foot-sub">Zero browser storage. Your keys stay in your wallet.</span>
              </div>
              <button
                type="button"
                className="btn ghost xs"
                onClick={() => void refreshWallets()}
                disabled={detecting}
              >
                <Icon name="refresh" size={12} />
                <span>{detecting ? "Scanning…" : "Rescan"}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
