import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Kit, ISupportedWallet } from "@stellar-wallets-kit/core";
import { api, type AccountInfo } from "./api";
import { plainError } from "../components/Toast";

// Stellar Wallets Kit V3 wallet IDs (same values the modules export).
// Declared locally so the kit itself is only downloaded when a wallet is actually used.
const VARIAL_ID = "varial";
const XBULL_ID = "xbull";
const ALBEDO_ID = "albedo";
const RABET_ID = "rabet";
const LOBSTR_ID = "lobstr";
const HANA_ID = "hana";
const SCOPULY_ID = "scopuly";
const HOTWALLET_ID = "hot-wallet";
const KLEVER_ID = "klever";
const ONEKEY_ID = "onekey";
const BITGET_WALLET_ID = "BitgetWallet";
const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export interface DetectedWallet {
  id: string;
  name: string;
  subtitle?: string;
  url: string;
  icon: string;
  isAvailable: boolean;
  kind: "extension" | "web" | "mobile";
  /** Honest badge: "extension" only when a browser extension is really injected. */
  presence: "extension" | "web" | "none";
}

interface WalletMeta {
  id: string;
  name: string;
  subtitle?: string;
  url: string;
  kind: "extension" | "web" | "mobile";
}

const WALLET_CATALOG: WalletMeta[] = [
  { id: VARIAL_ID, name: "Varial", subtitle: "Formerly Freighter", url: "https://docs.varialwallet.com", kind: "extension" },
  { id: XBULL_ID, name: "xBull", subtitle: "Browser & mobile", url: "https://xbull.app", kind: "extension" },
  { id: ALBEDO_ID, name: "Albedo", subtitle: "Web signer", url: "https://albedo.link", kind: "web" },
  { id: RABET_ID, name: "Rabet", subtitle: "Browser extension", url: "https://rabet.io", kind: "extension" },
  { id: LOBSTR_ID, name: "LOBSTR", subtitle: "Extension & mobile", url: "https://lobstr.co", kind: "extension" },
  { id: HANA_ID, name: "Hana", subtitle: "Multi-chain wallet", url: "https://hanawallet.io", kind: "extension" },
  { id: SCOPULY_ID, name: "Scopuly", subtitle: "Stellar wallet", url: "https://scopuly.com", kind: "web" },
  { id: HOTWALLET_ID, name: "HOT Wallet", subtitle: "Multi-chain wallet", url: "https://hot-labs.org", kind: "mobile" },
  { id: KLEVER_ID, name: "Klever", subtitle: "Browser extension", url: "https://klever.io", kind: "extension" },
  { id: ONEKEY_ID, name: "OneKey", subtitle: "Hardware & extension", url: "https://onekey.so", kind: "extension" },
  { id: BITGET_WALLET_ID, name: "Bitget Wallet", subtitle: "Browser extension", url: "https://web3.bitget.com", kind: "extension" },
];

let kitInstance: Kit | null = null;
let kitLoading: Promise<Kit> | null = null;
let activeWalletId: string | null = null;
let activeAddress: string | null = null;

/**
 * Lazily downloads Stellar Wallets Kit V3 and creates a 100% memory-only instance.
 * The kit is not part of the landing page bundle; it loads when a wallet is
 * detected, connected, or asked to sign. Never sets a storageNamespace and
 * explicitly injects createMemoryStorage() so zero browser storage is ever touched.
 */
export function getWalletKit(): Promise<Kit> {
  if (kitInstance) return Promise.resolve(kitInstance);
  if (!kitLoading) {
    kitLoading = (async () => {
      const [core, varial, xbull, albedo, rabet, lobstr, hana, scopuly, hotwallet, klever, onekey, bitget] =
        await Promise.all([
          import("@stellar-wallets-kit/core"),
          import("@stellar-wallets-kit/modules/wallets/varial"),
          import("@stellar-wallets-kit/modules/wallets/xbull"),
          import("@stellar-wallets-kit/modules/wallets/albedo"),
          import("@stellar-wallets-kit/modules/wallets/rabet"),
          import("@stellar-wallets-kit/modules/wallets/lobstr"),
          import("@stellar-wallets-kit/modules/wallets/hana"),
          import("@stellar-wallets-kit/modules/wallets/scopuly"),
          import("@stellar-wallets-kit/modules/wallets/hotwallet"),
          import("@stellar-wallets-kit/modules/wallets/klever"),
          import("@stellar-wallets-kit/modules/wallets/onekey"),
          import("@stellar-wallets-kit/modules/wallets/bitget"),
        ]);
      kitInstance = new core.Kit({
        network: core.Networks.TESTNET,
        storage: core.createMemoryStorage(),
        modules: [
          new varial.VarialModule(),
          new xbull.xBullModule(),
          new albedo.AlbedoModule(),
          new rabet.RabetModule(),
          new lobstr.LobstrModule(),
          new hana.HanaModule(),
          new scopuly.ScopulyModule(),
          new hotwallet.HotWalletModule(),
          new klever.KleverModule(),
          new onekey.OneKeyModule(),
          new bitget.BitgetModule(),
        ],
      });
      return kitInstance;
    })().catch((err) => {
      kitLoading = null;
      throw err;
    });
  }
  return kitLoading;
}

/**
 * Returns true only when a real browser-extension provider is injected.
 * Web/PWA signers (Albedo, HOT, Scopuly, and xBull's web popup) report
 * isAvailable = true even when nothing is installed, so they must not be
 * counted as installed extensions.
 */
export function hasInjectedExtension(id: string): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, any>;
  switch (id) {
    case VARIAL_ID:
      return false; // decided from the kit's own availability check below
    case XBULL_ID:
      return Boolean(w.xBullSDK);
    case RABET_ID:
      return Boolean(w.rabet);
    case HANA_ID:
      return Boolean(w.hanaWallet?.stellar);
    case KLEVER_ID:
      return Boolean(w.kleverWallet?.stellar);
    case ONEKEY_ID:
      return Boolean(w.$onekey?.stellar);
    case BITGET_WALLET_ID:
      return Boolean(w.bitkeep?.stellar);
    case SCOPULY_ID:
      return w.scopuly?.isScopuly === true && w.scopuly?.platform === "extension";
    case LOBSTR_ID:
      // LOBSTR signs through its own web flow / mobile app; treat as web unless proven injected.
      return false;
    default:
      return false;
  }
}

const WEB_SIGNERS = new Set<string>([ALBEDO_ID, HOTWALLET_ID, SCOPULY_ID, XBULL_ID]);

export async function detectInstalledWallets(): Promise<DetectedWallet[]> {
  const kit = await getWalletKit();
  let supported: ISupportedWallet[] = [];
  try {
    supported = await kit.refreshSupportedWallets();
  } catch {
    supported = [];
  }

  const byId = new Map(supported.map((w) => [w.id, w]));
  const list: DetectedWallet[] = WALLET_CATALOG.map((meta) => {
    const found = byId.get(meta.id);
    return {
      id: meta.id,
      name: meta.name,
      subtitle: meta.subtitle,
      url: found?.url || meta.url,
      icon: found?.icon || "",
      isAvailable: Boolean(found?.isAvailable),
      kind: meta.kind,
      presence: "none" as DetectedWallet["presence"],
    };
  });

  for (const item of list) {
    if (WEB_SIGNERS.has(item.id)) {
      item.presence = hasInjectedExtension(item.id) ? "extension" : "web";
    } else if (item.isAvailable || hasInjectedExtension(item.id)) {
      item.presence = "extension";
    }
  }

  // Sort detected wallets first while keeping Varial at top when equal
  const rank = (w: DetectedWallet) => (w.presence === "extension" ? 0 : w.presence === "web" ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b));
}

export function getWalletDisplayName(walletId: string | null | undefined): string {
  if (!walletId) return "Stellar Wallet";
  const match = WALLET_CATALOG.find((w) => w.id === walletId);
  return match ? match.name : walletId;
}

export function getActiveWalletState(): { walletId: string | null; address: string | null } {
  return { walletId: activeWalletId, address: activeAddress };
}

export async function signTransactionWithActiveWallet(
  xdr: string,
  walletAddress: string
): Promise<string> {
  const kit = await getWalletKit();
  if (!activeWalletId) {
    throw new Error("Connect a Stellar wallet first to sign this transaction.");
  }
  kit.setWallet(activeWalletId);
  const res = await kit.signTransaction(xdr, {
    networkPassphrase: TESTNET_PASSPHRASE,
    address: walletAddress,
  });
  if (!res?.signedTxXdr) {
    throw new Error("Transaction signing was cancelled in your wallet.");
  }
  return res.signedTxXdr;
}

export async function connectWalletAndSignIn(walletId: string): Promise<{
  account: AccountInfo;
  walletId: string;
  walletName: string;
}> {
  const kit = await getWalletKit();
  kit.setWallet(walletId);

  const addrRes = await kit.fetchAddress();
  const walletAddress = addrRes?.address;
  if (!walletAddress || !walletAddress.startsWith("G")) {
    throw new Error("Wallet did not return a valid Stellar address.");
  }

  const { nonce, message, transactionXdr } = await api.challenge(walletAddress);

  const isUnsupportedSignMessage = (err: unknown): boolean => {
    const e = err as { code?: number; message?: string } | null;
    if (e && e.code === -3) return true;
    const msg = String(e?.message || err || "");
    return /does not support|not supported|unsupported|signMessage/i.test(msg);
  };

  const signViaTransaction = async () => {
    const txRes = await kit.signTransaction(transactionXdr, {
      networkPassphrase: TESTNET_PASSPHRASE,
      address: walletAddress,
    });
    const signedTxXdr = txRes?.signedTxXdr;
    if (!signedTxXdr) {
      throw new Error("Sign-in request was cancelled in your wallet.");
    }
    return api.verify({ walletAddress, nonce, signedTxXdr });
  };

  let verified: { authenticated: boolean; account: AccountInfo };
  if (walletId === ALBEDO_ID) {
    verified = await signViaTransaction();
  } else {
    try {
      const signed = await kit.signMessage(message, {
        networkPassphrase: TESTNET_PASSPHRASE,
        address: walletAddress,
      });
      const signature = signed?.signedMessage;
      if (!signature) {
        throw new Error("Sign-in request was cancelled in your wallet.");
      }
      verified = await api.verify({ walletAddress, nonce, signature });
    } catch (err) {
      if (isUnsupportedSignMessage(err)) {
        verified = await signViaTransaction();
      } else {
        throw err;
      }
    }
  }
  activeWalletId = walletId;
  activeAddress = walletAddress;

  return {
    account: verified.account,
    walletId,
    walletName: getWalletDisplayName(walletId),
  };
}

export async function disconnectActiveWallet(): Promise<void> {
  try {
    if (kitInstance) {
      await kitInstance.disconnect();
    }
  } catch {}
  activeWalletId = null;
  activeAddress = null;
  try {
    await api.logout();
  } catch {}
}

export interface WalletContextValue {
  account: AccountInfo | null;
  walletId: string | null;
  walletName: string | null;
  wallets: DetectedWallet[];
  detecting: boolean;
  connectingId: string | null;
  modalOpen: boolean;
  error: string | null;
  openModal: () => void;
  closeModal: () => void;
  refreshWallets: () => Promise<void>;
  connect: (walletId: string) => Promise<AccountInfo | null>;
  disconnect: () => Promise<void>;
  clearError: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);
  const [wallets, setWallets] = useState<DetectedWallet[]>(() =>
    WALLET_CATALOG.map((m) => ({ ...m, icon: "", isAvailable: false, presence: "none" as const }))
  );
  const [detecting, setDetecting] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .me()
      .then((res) => {
        if (!active) return;
        if (res.account) {
          setAccount(res.account);
          activeAddress = res.account.walletAddress;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const refreshWallets = useCallback(async () => {
    setDetecting(true);
    try {
      const detected = await detectInstalledWallets();
      setWallets(detected);
    } finally {
      setDetecting(false);
    }
  }, []);

  const openModal = useCallback(() => {
    setError(null);
    setModalOpen(true);
    void refreshWallets();
  }, [refreshWallets]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setError(null);
  }, []);

  const connect = useCallback(async (id: string) => {
    setConnectingId(id);
    setError(null);
    try {
      const res = await connectWalletAndSignIn(id);
      setAccount(res.account);
      setWalletId(res.walletId);
      setModalOpen(false);
      return res.account;
    } catch (e: any) {
      setError(
        plainError(
          e,
          "Could not connect to that wallet. Make sure it is unlocked and set to Stellar Testnet."
        )
      );
      return null;
    } finally {
      setConnectingId(null);
    }
  }, []);

  const disconnect = useCallback(async () => {
    await disconnectActiveWallet();
    setAccount(null);
    setWalletId(null);
    setModalOpen(false);
  }, []);

  const value = useMemo<WalletContextValue>(
    () => ({
      account,
      walletId,
      walletName: walletId ? getWalletDisplayName(walletId) : account ? "Stellar Wallet" : null,
      wallets,
      detecting,
      connectingId,
      modalOpen,
      error,
      openModal,
      closeModal,
      refreshWallets,
      connect,
      disconnect,
      clearError: () => setError(null),
    }),
    [account, walletId, wallets, detecting, connectingId, modalOpen, error, openModal, closeModal, refreshWallets, connect, disconnect]
  );

  return React.createElement(WalletContext.Provider, { value }, children);
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
