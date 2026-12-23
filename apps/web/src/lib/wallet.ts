import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  Kit,
  Networks,
  createMemoryStorage,
  type ISupportedWallet,
  type ModuleInterface,
} from "@stellar-wallets-kit/core";
import { VarialModule, VARIAL_ID } from "@stellar-wallets-kit/modules/wallets/varial";
import { xBullModule, XBULL_ID } from "@stellar-wallets-kit/modules/wallets/xbull";
import { AlbedoModule, ALBEDO_ID } from "@stellar-wallets-kit/modules/wallets/albedo";
import { RabetModule, RABET_ID } from "@stellar-wallets-kit/modules/wallets/rabet";
import { LobstrModule, LOBSTR_ID } from "@stellar-wallets-kit/modules/wallets/lobstr";
import { HanaModule, HANA_ID } from "@stellar-wallets-kit/modules/wallets/hana";
import { ScopulyModule, SCOPULY_ID } from "@stellar-wallets-kit/modules/wallets/scopuly";
import { HotWalletModule, HOTWALLET_ID } from "@stellar-wallets-kit/modules/wallets/hotwallet";
import { KleverModule, KLEVER_ID } from "@stellar-wallets-kit/modules/wallets/klever";
import { OneKeyModule, ONEKEY_ID } from "@stellar-wallets-kit/modules/wallets/onekey";
import { BitgetModule, BITGET_WALLET_ID } from "@stellar-wallets-kit/modules/wallets/bitget";
import { api, type AccountInfo } from "./api";

export interface DetectedWallet {
  id: string;
  name: string;
  subtitle?: string;
  url: string;
  icon: string;
  isAvailable: boolean;
  kind: "extension" | "web" | "mobile";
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
let activeWalletId: string | null = null;
let activeAddress: string | null = null;

function createModules(): ModuleInterface[] {
  return [
    new VarialModule(),
    new xBullModule(),
    new AlbedoModule(),
    new RabetModule(),
    new LobstrModule(),
    new HanaModule(),
    new ScopulyModule(),
    new HotWalletModule(),
    new KleverModule(),
    new OneKeyModule(),
    new BitgetModule(),
  ];
}

/**
 * Lazily creates a 100% memory-only Stellar Wallets Kit V3 instance.
 * Never sets a storageNamespace and explicitly injects createMemoryStorage()
 * so zero browser storage is ever touched.
 */
export function getWalletKit(): Kit {
  if (!kitInstance) {
    kitInstance = new Kit({
      network: Networks.TESTNET,
      storage: createMemoryStorage(),
      modules: createModules(),
    });
  }
  return kitInstance;
}

export async function detectInstalledWallets(): Promise<DetectedWallet[]> {
  const kit = getWalletKit();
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
    };
  });

  // Sort detected wallets first while keeping Varial at top when equal
  return list.sort((a, b) => {
    if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
    return 0;
  });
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
  const kit = getWalletKit();
  if (!activeWalletId) {
    throw new Error("Connect a Stellar wallet first to sign this transaction.");
  }
  kit.setWallet(activeWalletId);
  const res = await kit.signTransaction(xdr, {
    networkPassphrase: Networks.TESTNET,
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
  const kit = getWalletKit();
  kit.setWallet(walletId);

  const addrRes = await kit.fetchAddress();
  const walletAddress = addrRes?.address;
  if (!walletAddress || !walletAddress.startsWith("G")) {
    throw new Error("Wallet did not return a valid Stellar address.");
  }

  const { nonce, message } = await api.challenge(walletAddress);
  const signed = await kit.signMessage(message, {
    networkPassphrase: Networks.TESTNET,
    address: walletAddress,
  });

  const signature = signed?.signedMessage;
  if (!signature) {
    throw new Error("Sign-in request was cancelled in your wallet.");
  }

  const verified = await api.verify({ walletAddress, nonce, signature });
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
    WALLET_CATALOG.map((m) => ({ ...m, icon: "", isAvailable: false }))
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
      setError(e?.message || "Could not connect to that wallet. Make sure it is unlocked and set to Stellar Testnet.");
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
