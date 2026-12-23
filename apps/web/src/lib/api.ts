export type Theme = "dark" | "light";

export interface AccountInfo {
  id: string;
  walletAddress: string;
  displayName: string;
  theme: Theme;
  createdAt: string;
}

export interface VaultLabelRecord {
  id: number;
  account_id: string;
  target_address: string;
  label: string;
  note: string;
  created_at: string;
  updated_at: string;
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
    apiFetch<{ nonce: string; message: string; transactionXdr: string; expiresAt: string }>("/api/auth/challenge", {
      method: "POST",
      body: JSON.stringify({ walletAddress }),
    }),
  verify: (payload: { walletAddress: string; nonce: string; signature?: string; signedTxXdr?: string }) =>
    apiFetch<{ authenticated: boolean; account: AccountInfo }>("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  logoutAll: () => apiFetch<{ ok: boolean; revokedCount: number }>("/api/auth/logout-all", { method: "POST" }),
  listLabels: () => apiFetch<{ labels: VaultLabelRecord[] }>("/api/labels"),
  saveLabel: (payload: { targetAddress: string; label: string; note?: string }) =>
    apiFetch<{ ok: boolean; labels: VaultLabelRecord[] }>("/api/labels", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteLabel: (targetAddress: string) =>
    apiFetch<{ ok: boolean; labels: VaultLabelRecord[] }>(
      `/api/labels?targetAddress=${encodeURIComponent(targetAddress)}`,
      { method: "DELETE" }
    ),
  faucet: (walletAddress: string) =>
    apiFetch<{ ok: boolean; alreadyFunded?: boolean; txHash?: string | null; error?: string }>("/api/faucet", {
      method: "POST",
      body: JSON.stringify({ walletAddress }),
    }),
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
