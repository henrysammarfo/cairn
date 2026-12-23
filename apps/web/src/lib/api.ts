export type Theme = "dark" | "light";

export interface AccountInfo {
  id: string;
  walletAddress: string;
  displayName: string;
  theme: Theme;
  createdAt: string;
}

export interface SavedTxRecord {
  id: number;
  account_id: string;
  tx_hash: string;
  kind: string;
  summary: string;
  created_at: string;
}

export interface ChainStatusResponse {
  ok: boolean;
  network?: string;
  rpcUrl?: string;
  protocolVersion?: number;
  latestLedger?: number;
  checkedAt?: string;
  error?: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function readThemeCookie(): Theme {
  if (typeof document === "undefined") return "dark";
  const match = document.cookie.match(/(?:^|;\s*)cairn_theme=(dark|light)(?:;|$)/);
  return match && match[1] === "light" ? "light" : "dark";
}

export function writeThemeCookie(theme: Theme): void {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `cairn_theme=${theme}; SameSite=Lax; Path=/; Max-Age=31536000${secure}`;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(path, { ...init, headers, credentials: "include" });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError("Same-origin API unavailable.", res.status || 503);
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  health: () => apiFetch<{ ok: boolean; mode: string; protocol: number; rpcUrl: string }>("/api/health"),
  chainStatus: () => apiFetch<ChainStatusResponse>("/api/chain/status"),
  me: () => apiFetch<{ authenticated: boolean; account?: AccountInfo }>("/api/auth/me"),
  challenge: (walletAddress: string) =>
    apiFetch<{ nonce: string; message: string; expiresAt: string }>("/api/auth/challenge", {
      method: "POST",
      body: JSON.stringify({ walletAddress }),
    }),
  verify: (payload: { walletAddress: string; nonce: string; signature: string }) =>
    apiFetch<{ authenticated: boolean; account: AccountInfo }>("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  fundFriendbot: (walletAddress: string) =>
    apiFetch<{ ok: boolean; alreadyFunded?: boolean; txHash?: string | null; error?: string }>("/api/faucet", {
      method: "POST",
      body: JSON.stringify({ walletAddress }),
    }),
  listTxs: () => apiFetch<{ txs: SavedTxRecord[] }>("/api/txs"),
  saveTx: (payload: { txHash: string; kind: string; summary: string }) =>
    apiFetch<{ ok: boolean; txs: SavedTxRecord[] }>("/api/txs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  saveTheme: (theme: Theme) =>
    apiFetch<{ ok: boolean; theme: Theme }>("/api/preferences", {
      method: "PATCH",
      body: JSON.stringify({ theme }),
    }),
};

declare global {
  interface Window {
    freighterApi?: {
      isConnected?: () => Promise<{ isConnected: boolean } | boolean>;
      requestAccess?: () => Promise<{ address: string; error?: string } | string>;
      getAddress?: () => Promise<{ address: string; error?: string }>;
      signMessage?: (
        message: string,
        opts?: { address?: string; networkPassphrase?: string }
      ) => Promise<{ signedMessage: string | Uint8Array; error?: string } | string>;
      signTransaction?: (
        xdr: string,
        opts?: { networkPassphrase?: string; address?: string }
      ) => Promise<{ signedTxXdr: string; error?: string } | string>;
    };
  }
}

export async function connectFreighterAndSignIn(): Promise<AccountInfo> {
  const freighter = typeof window !== "undefined" ? window.freighterApi : undefined;
  if (!freighter) {
    throw new Error(
      "Freighter browser extension was not detected. Install Freighter on Stellar Testnet to sign live transactions."
    );
  }
  const access = freighter.requestAccess ? await freighter.requestAccess() : await freighter.getAddress?.();
  const walletAddress = typeof access === "string" ? access : access?.address;
  if (!walletAddress || !walletAddress.startsWith("G")) {
    throw new Error("Freighter did not return a Stellar G... address.");
  }
  const { nonce, message } = await api.challenge(walletAddress);
  if (!freighter.signMessage) {
    throw new Error("Your Freighter version does not support SEP-0043 message signing.");
  }
  const signed = await freighter.signMessage(message, {
    address: walletAddress,
    networkPassphrase: "Test SDF Network ; September 2015",
  });
  let signature = "";
  if (typeof signed === "string") {
    signature = signed;
  } else if (signed?.signedMessage) {
    if (typeof signed.signedMessage === "string") {
      signature = signed.signedMessage;
    } else {
      let bin = "";
      for (let i = 0; i < signed.signedMessage.length; i++) {
        bin += String.fromCharCode(signed.signedMessage[i]!);
      }
      signature = btoa(bin);
    }
  }
  if (!signature) throw new Error("Message signing was cancelled.");
  const res = await api.verify({ walletAddress, nonce, signature });
  return res.account;
}
