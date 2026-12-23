/**
 * Cairn Same-Origin API (Cloudflare Pages Functions + D1)
 *
 * 100% live architecture — ZERO seeded balances, ZERO simulated transactions.
 * D1 stores ONLY:
 * - accounts (Stellar G... wallet addresses + theme preference)
 * - sessions (SHA-256 hashes of 32-byte CSPRNG HttpOnly cookie tokens)
 * - auth_challenges (single-use 5-min SEP-0043 Ed25519 nonces)
 * - saved_txs (real on-chain Stellar Testnet transaction hashes submitted by the user)
 */

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { changes?: number; last_row_id?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface Env {
  DB: D1DatabaseLike;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  FRIENDBOT_FETCH?: (url: string) => Promise<Response>;
  RPC_FETCH?: (url: string, init: RequestInit) => Promise<Response>;
}

export interface AccountRow {
  id: string;
  wallet_address: string;
  display_name: string;
  theme: "dark" | "light";
  created_at: string;
  updated_at: string;
}

export interface VaultLabelRow {
  id: number;
  account_id: string;
  target_address: string;
  label: string;
  note: string;
  created_at: string;
  updated_at: string;
}

function isValidStellarTargetAddress(addr: string): boolean {
  return /^[GC][A-Z2-7]{55}$/.test(addr);
}

interface SavedTxRow {
  id: number;
  account_id: string;
  tx_hash: string;
  kind: string;
  summary: string;
  created_at: string;
}

const SESSION_COOKIE = "cairn_session";
const THEME_COOKIE = "cairn_theme";
const SESSION_TTL_SEC = 604800; // 7 days
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RPC_URL = "https://soroban-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";

function securityHeaders(): Headers {
  const h = new Headers();
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "DENY");
  h.set("Cache-Control", "no-store");
  return h;
}

function json(data: unknown, status = 200, extraCookies: string[] = []): Response {
  const headers = securityHeaders();
  for (const c of extraCookies) headers.append("Set-Cookie", c);
  return new Response(JSON.stringify(data), { status, headers });
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function isLocalHttp(request: Request): boolean {
  try {
    const u = new URL(request.url);
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

function buildSessionCookie(rawToken: string, request: Request, maxAge = SESSION_TTL_SEC): string {
  const parts = [
    `${SESSION_COOKIE}=${rawToken}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${maxAge}`,
  ];
  if (!isLocalHttp(request)) parts.splice(2, 0, "Secure");
  return parts.join("; ");
}

function buildThemeCookie(theme: "dark" | "light", request: Request): string {
  const parts = [`${THEME_COOKIE}=${theme}`, "SameSite=Lax", "Path=/", "Max-Age=31536000"];
  if (!isLocalHttp(request)) parts.splice(2, 0, "Secure");
  return parts.join("; ");
}

function validateCsrfOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try {
    const reqUrl = new URL(request.url);
    const origUrl = new URL(origin);
    if (origUrl.origin === reqUrl.origin) return true;
    if (origUrl.origin === "https://cairn-c8q.pages.dev") return true;
    if (origUrl.protocol === "http:" && (origUrl.hostname === "localhost" || origUrl.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i]!.toString(16).padStart(2, "0");
  return out;
}

function randomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(digest));
}

function crc16Xmodem(bytes: Uint8Array): number {
  let crc = 0x0000;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i]! << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function decodeStellarPublicKey(address: string): Uint8Array | null {
  if (typeof address !== "string" || address.length !== 56 || !address.startsWith("G")) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < address.length; i++) {
    const idx = BASE32.indexOf(address[i]!);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  if (out.length !== 35) return null;
  const raw = new Uint8Array(out);
  if (raw[0] !== 0x30) return null;
  const payload = raw.subarray(0, 33);
  const expectedCrc = raw[33]! | (raw[34]! << 8);
  if (crc16Xmodem(payload) !== expectedCrc) return null;
  return raw.subarray(1, 33);
}

function decodeSignatureBytes(signature: string): Uint8Array | null {
  if (typeof signature !== "string" || signature.length < 64) return null;
  const trimmed = signature.trim();
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) {
    const bytes = new Uint8Array(64);
    for (let i = 0; i < 64; i++) bytes[i] = parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }
  try {
    const normalized = trimmed.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    const bin = atob(normalized + pad);
    if (bin.length !== 64) return null;
    const bytes = new Uint8Array(64);
    for (let i = 0; i < 64; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export async function verifyStellarMessageSignature(
  walletAddress: string,
  message: string,
  signature: string
): Promise<boolean> {
  const pubkey = decodeStellarPublicKey(walletAddress);
  const sigBytes = decodeSignatureBytes(signature);
  if (!pubkey || !sigBytes) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      pubkey as BufferSource,
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    const prefixed = new TextEncoder().encode("Stellar Signed Message:\n" + message);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", prefixed));
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sigBytes as BufferSource, digest as BufferSource);
  } catch {
    return false;
  }
}

const STELLAR_TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const AUTH_DATA_NAME = "cairn_auth";
const ENVELOPE_TYPE_TX = 2;
const KEY_TYPE_ED25519 = 0;
const PRECOND_TIME = 1;
const MEMO_NONE = 0;
const OP_MANAGE_DATA = 10;

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64.trim());
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function xdrU32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, false);
  return b;
}

function xdrU64(n: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n, false);
  return b;
}

function xdrOpaque(data: Uint8Array): Uint8Array {
  const pad = (4 - (data.length % 4)) % 4;
  return concatBytes([xdrU32(data.length), data, new Uint8Array(pad)]);
}

/**
 * Builds an unsigned SEP-0010-style Stellar Testnet auth TransactionEnvelope XDR:
 * - sourceAccount = user's G... public key
 * - fee = 100 stroops, seqNum = 0 (guaranteed non-executable on Stellar)
 * - timeBounds = [issuedAtSec - 60, expiresAtSec]
 * - 1 ManageData operation: key="cairn_auth", value=nonce
 */
export function buildStellarAuthTransactionXdr(
  walletAddress: string,
  nonce: string,
  issuedAtSec: number,
  expiresAtSec: number
): string {
  const pubkey = decodeStellarPublicKey(walletAddress);
  if (!pubkey) throw new Error("Invalid Stellar public key");
  const enc = new TextEncoder();
  const minTime = BigInt(Math.max(0, Math.floor(issuedAtSec) - 60));
  const maxTime = BigInt(Math.max(1, Math.floor(expiresAtSec)));

  const txBody = concatBytes([
    xdrU32(KEY_TYPE_ED25519),
    pubkey,
    xdrU32(100), // standard base fee (non-executable because seqNum = 0)
    xdrU64(0n), // seqNum = 0
    xdrU32(PRECOND_TIME),
    xdrU64(minTime),
    xdrU64(maxTime),
    xdrU32(MEMO_NONE),
    xdrU32(1), // 1 operation
    xdrU32(0), // operation.sourceAccount = None
    xdrU32(OP_MANAGE_DATA),
    xdrOpaque(enc.encode(AUTH_DATA_NAME)),
    xdrU32(1), // dataValue present
    xdrOpaque(enc.encode(nonce)),
    xdrU32(0), // TransactionExt = 0
  ]);

  const envelope = concatBytes([
    xdrU32(ENVELOPE_TYPE_TX),
    txBody,
    xdrU32(0), // 0 signatures
  ]);
  return bytesToBase64(envelope);
}

class XdrReader {
  bytes: Uint8Array;
  private view: DataView;
  offset = 0;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  remaining(): number {
    return this.bytes.length - this.offset;
  }
  u32(): number {
    if (this.remaining() < 4) throw new Error("XDR EOF u32");
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }
  u64(): bigint {
    if (this.remaining() < 8) throw new Error("XDR EOF u64");
    const v = this.view.getBigUint64(this.offset, false);
    this.offset += 8;
    return v;
  }
  fixed(len: number): Uint8Array {
    if (this.remaining() < len) throw new Error("XDR EOF fixed");
    const out = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return out;
  }
  opaque(maxLen = 256): Uint8Array {
    const len = this.u32();
    if (len > maxLen) throw new Error("XDR opaque too large");
    const pad = (4 - (len % 4)) % 4;
    if (this.remaining() < len + pad) throw new Error("XDR EOF opaque");
    const out = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len + pad;
    return out;
  }
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/**
 * Cryptographically verifies a wallet-signed SEP-0010-style ManageData auth
 * TransactionEnvelope XDR against the exact wallet public key, Testnet network
 * passphrase, sequence 0, valid timeBounds, and expected single-use nonce.
 */
export async function verifyStellarAuthTransactionSignature(
  walletAddress: string,
  expectedNonce: string,
  signedTxXdr: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  const pubkey = decodeStellarPublicKey(walletAddress);
  if (!pubkey || typeof signedTxXdr !== "string" || signedTxXdr.length < 40) return false;
  const raw = base64ToBytes(signedTxXdr);
  if (!raw || raw.length < 100 || raw.length > 4096) return false;

  try {
    const r = new XdrReader(raw);
    if (r.u32() !== ENVELOPE_TYPE_TX) return false;

    const txStart = r.offset;
    // sourceAccount
    if (r.u32() !== KEY_TYPE_ED25519) return false;
    const srcPub = r.fixed(32);
    if (!bytesEqual(srcPub, pubkey)) return false;

    // fee + seqNum (must be 0 so it can never be submitted on-chain)
    const _fee = r.u32();
    const seqNum = r.u64();
    if (seqNum !== 0n) return false;

    // preconditions (must be PRECOND_TIME with valid non-expired bounds)
    if (r.u32() !== PRECOND_TIME) return false;
    const minTime = r.u64();
    const maxTime = r.u64();
    const nowBig = BigInt(nowSec);
    if (maxTime === 0n || maxTime < minTime) return false;
    if (nowBig > maxTime || nowBig + 120n < minTime) return false;

    // memo must be MEMO_NONE
    if (r.u32() !== MEMO_NONE) return false;

    // exactly 1 ManageData operation
    if (r.u32() !== 1) return false;
    const hasOpSrc = r.u32();
    if (hasOpSrc === 1) {
      if (r.u32() !== KEY_TYPE_ED25519) return false;
      if (!bytesEqual(r.fixed(32), pubkey)) return false;
    } else if (hasOpSrc !== 0) {
      return false;
    }

    if (r.u32() !== OP_MANAGE_DATA) return false;
    const dec = new TextDecoder("utf-8", { fatal: true });
    const dataName = dec.decode(r.opaque(64));
    if (dataName !== AUTH_DATA_NAME) return false;
    if (r.u32() !== 1) return false;
    const dataValue = dec.decode(r.opaque(64));
    if (dataValue !== expectedNonce) return false;

    // TransactionExt must be 0
    if (r.u32() !== 0) return false;
    const txEnd = r.offset;

    // signatures array
    const sigCount = r.u32();
    if (sigCount < 1 || sigCount > 20) return false;
    const sigs: { hint: Uint8Array; sig: Uint8Array }[] = [];
    for (let i = 0; i < sigCount; i++) {
      const hint = r.fixed(4);
      const sig = r.opaque(64);
      if (sig.length !== 64) return false;
      sigs.push({ hint, sig });
    }
    if (r.remaining() !== 0) return false;

    const txBytes = raw.subarray(txStart, txEnd);
    const networkId = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(STELLAR_TESTNET_PASSPHRASE))
    );
    const tagged = concatBytes([networkId, xdrU32(ENVELOPE_TYPE_TX), txBytes]);
    const txHash = new Uint8Array(await crypto.subtle.digest("SHA-256", tagged));

    const key = await crypto.subtle.importKey(
      "raw",
      pubkey as BufferSource,
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    const expectedHint = pubkey.subarray(28, 32);
    for (const { hint, sig } of sigs) {
      if (!bytesEqual(hint, expectedHint)) continue;
      const ok = await crypto.subtle.verify(
        { name: "Ed25519" },
        key,
        sig as BufferSource,
        txHash as BufferSource
      );
      if (ok) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function sanitizeAccount(a: AccountRow) {
  return {
    id: a.id,
    walletAddress: a.wallet_address,
    displayName: a.display_name,
    theme: a.theme,
    createdAt: a.created_at,
  };
}

async function createSession(db: D1DatabaseLike, accountId: string, request: Request): Promise<string> {
  const rawToken = randomHex(32);
  const idHash = await sha256Hex(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SEC * 1000);
  const ua = (request.headers.get("User-Agent") || "").slice(0, 200);
  await db
    .prepare(
      "INSERT INTO sessions (id_hash, account_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(idHash, accountId, now.toISOString(), expires.toISOString(), now.toISOString(), ua)
    .run();
  return rawToken;
}

async function getAuthenticatedAccount(
  db: D1DatabaseLike,
  request: Request
): Promise<{ account: AccountRow; sessionHash: string } | null> {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken || rawToken.length < 32) return null;
  const idHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const row = await db
    .prepare(
      "SELECT a.id, a.wallet_address, a.display_name, a.theme, a.created_at, a.updated_at FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.id_hash = ? AND s.expires_at > ?"
    )
    .bind(idHash, nowIso)
    .first<AccountRow>();
  if (!row) return null;
  await db.prepare("UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?").bind(nowIso, idHash).run();
  return { account: row, sessionHash: idHash };
}

async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function handleApiRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: securityHeaders() });
  }

  if (!validateCsrfOrigin(request)) {
    return json({ error: "Invalid request origin" }, 403);
  }

  // GET /api/health
  if (method === "GET" && path === "/api/health") {
    return json({ ok: true, mode: "d1-live-testnet", protocol: 30, rpcUrl: RPC_URL });
  }

  // GET /api/chain/status — live Stellar Testnet RPC health + latest ledger
  if (method === "GET" && path === "/api/chain/status") {
    try {
      const doFetch = env.RPC_FETCH ?? fetch;
      const rpcRes = await doFetch(RPC_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestLedger", params: {} }),
      });
      if (!rpcRes.ok) return json({ ok: false, error: `RPC HTTP ${rpcRes.status}` }, 502);
      const rpcJson = (await rpcRes.json()) as {
        result?: { sequence?: number; protocolVersion?: number; id?: string };
        error?: unknown;
      };
      if (rpcJson.error || !rpcJson.result?.sequence) {
        return json({ ok: false, error: "RPC returned invalid ledger payload" }, 502);
      }
      return json({
        ok: true,
        network: "testnet",
        rpcUrl: RPC_URL,
        protocolVersion: rpcJson.result.protocolVersion ?? 30,
        latestLedger: rpcJson.result.sequence,
        checkedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      return json({ ok: false, error: err?.message || "Failed to reach Stellar Testnet RPC" }, 502);
    }
  }

  // POST /api/faucet — real Stellar Testnet Friendbot proxy (10,000 test XLM)
  if (method === "POST" && path === "/api/faucet") {
    const body = await readJsonBody<{ walletAddress?: string }>(request);
    let target = typeof body?.walletAddress === "string" ? body.walletAddress.trim() : "";
    if (!target && env?.DB) {
      const auth = await getAuthenticatedAccount(env.DB, request);
      if (auth) target = auth.account.wallet_address;
    }
    if (!decodeStellarPublicKey(target)) {
      return json({ error: "Provide a valid Stellar G... Testnet public key" }, 400);
    }
    try {
      const doFetch = env.FRIENDBOT_FETCH ?? ((u: string) => fetch(u));
      const fbRes = await doFetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(target)}`);
      const text = await fbRes.text();
      let payload: any = {};
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {}
      if (!fbRes.ok) {
        const detail = payload?.detail || payload?.title || `Friendbot HTTP ${fbRes.status}`;
        const alreadyFunded = typeof detail === "string" && detail.toLowerCase().includes("createaccountalreadyexist");
        return json(
          {
            ok: false,
            alreadyFunded,
            error: alreadyFunded
              ? "This Testnet account is already funded on Stellar Testnet."
              : detail,
          },
          alreadyFunded ? 200 : 502
        );
      }
      return json({
        ok: true,
        walletAddress: target,
        txHash: payload?.hash || null,
        fundedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      return json({ error: err?.message || "Friendbot request failed" }, 502);
    }
  }

  if (!env?.DB) {
    return json({ error: "Database binding (DB) is not configured" }, 503);
  }

  // GET /api/auth/me
  if (method === "GET" && path === "/api/auth/me") {
    const auth = await getAuthenticatedAccount(env.DB, request);
    if (!auth) return json({ authenticated: false });
    return json({ authenticated: true, account: sanitizeAccount(auth.account) });
  }

  // POST /api/auth/challenge
  if (method === "POST" && path === "/api/auth/challenge") {
    const body = await readJsonBody<{ walletAddress?: string }>(request);
    const walletAddress = typeof body?.walletAddress === "string" ? body.walletAddress.trim() : "";
    if (!decodeStellarPublicKey(walletAddress)) {
      return json({ error: "Enter a valid Stellar G... public key" }, 400);
    }
    const nonce = randomHex(16);
    const now = new Date();
    const expires = new Date(now.getTime() + CHALLENGE_TTL_MS);
    const message = [
      "Sign in to Cairn (Stellar Protocol 30 Testnet)",
      `Wallet: ${walletAddress}`,
      `Nonce: ${nonce}`,
      `Issued: ${now.toISOString()}`,
      `Expires: ${expires.toISOString()}`,
    ].join("\n");

    await env.DB.prepare(
      "INSERT INTO auth_challenges (nonce, wallet_address, message, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)"
    )
      .bind(nonce, walletAddress, message, expires.toISOString())
      .run();

    const transactionXdr = buildStellarAuthTransactionXdr(
      walletAddress,
      nonce,
      Math.floor(now.getTime() / 1000),
      Math.floor(expires.getTime() / 1000)
    );

    return json({ nonce, message, transactionXdr, expiresAt: expires.toISOString() });
  }

  // POST /api/auth/verify
  if (method === "POST" && path === "/api/auth/verify") {
    const body = await readJsonBody<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
      signedTxXdr?: string;
    }>(request);

    const walletAddress = typeof body?.walletAddress === "string" ? body.walletAddress.trim() : "";
    const nonce = typeof body?.nonce === "string" ? body.nonce.trim() : "";
    const signature = typeof body?.signature === "string" ? body.signature.trim() : "";
    const signedTxXdr = typeof body?.signedTxXdr === "string" ? body.signedTxXdr.trim() : "";

    if (!decodeStellarPublicKey(walletAddress) || !nonce || (!signature && !signedTxXdr)) {
      return json({ error: "Missing or invalid wallet verification fields" }, 400);
    }

    const nowIso = new Date().toISOString();
    const challenge = await env.DB.prepare(
      "SELECT nonce, wallet_address, message, expires_at, used_at FROM auth_challenges WHERE nonce = ? AND wallet_address = ?"
    )
      .bind(nonce, walletAddress)
      .first<{
        nonce: string;
        wallet_address: string;
        message: string;
        expires_at: string;
        used_at: string | null;
      }>();

    if (!challenge || challenge.used_at !== null || challenge.expires_at <= nowIso) {
      return json({ error: "Sign-in challenge expired or already used" }, 401);
    }

    const validSig = signedTxXdr
      ? await verifyStellarAuthTransactionSignature(walletAddress, challenge.nonce, signedTxXdr)
      : await verifyStellarMessageSignature(walletAddress, challenge.message, signature);
    if (!validSig) {
      return json({ error: "Invalid Ed25519 signature for challenge" }, 401);
    }

    const consume = await env.DB.prepare(
      "UPDATE auth_challenges SET used_at = ? WHERE nonce = ? AND wallet_address = ? AND used_at IS NULL AND expires_at > ?"
    )
      .bind(nowIso, nonce, walletAddress, nowIso)
      .run();

    if (!consume.meta || consume.meta.changes !== 1) {
      return json({ error: "Sign-in challenge already consumed" }, 401);
    }

    let account = await env.DB.prepare("SELECT * FROM accounts WHERE wallet_address = ?")
      .bind(walletAddress)
      .first<AccountRow>();

    if (!account) {
      const accountId = `wlt_${randomHex(12)}`;
      const shortWallet = `${walletAddress.slice(0, 5)}…${walletAddress.slice(-5)}`;
      const cookies = parseCookies(request.headers.get("Cookie"));
      const initialTheme: "dark" | "light" = cookies[THEME_COOKIE] === "light" ? "light" : "dark";
      await env.DB.prepare(
        "INSERT INTO accounts (id, wallet_address, display_name, theme, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
        .bind(accountId, walletAddress, shortWallet, initialTheme, nowIso, nowIso)
        .run();
      account = await env.DB.prepare("SELECT * FROM accounts WHERE id = ?")
        .bind(accountId)
        .first<AccountRow>();
    }

    if (!account) return json({ error: "Failed to load wallet account" }, 500);

    const rawToken = await createSession(env.DB, account.id, request);
    return json(
      { authenticated: true, account: sanitizeAccount(account) },
      200,
      [buildSessionCookie(rawToken, request), buildThemeCookie(account.theme, request)]
    );
  }

  // POST /api/auth/logout
  if (method === "POST" && path === "/api/auth/logout") {
    const cookies = parseCookies(request.headers.get("Cookie"));
    const rawToken = cookies[SESSION_COOKIE];
    if (rawToken) {
      const idHash = await sha256Hex(rawToken);
      await env.DB.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(idHash).run();
    }
    return json({ ok: true }, 200, [buildSessionCookie("", request, 0)]);
  }

  // Authenticated routes below
  const auth = await getAuthenticatedAccount(env.DB, request);
  if (!auth) return json({ error: "Authentication required" }, 401);
  const { account } = auth;

  // GET /api/txs — user's real submitted on-chain transactions
  if (method === "GET" && path === "/api/txs") {
    const rows = await env.DB.prepare(
      "SELECT id, account_id, tx_hash, kind, summary, created_at FROM saved_txs WHERE account_id = ? ORDER BY id DESC LIMIT 30"
    )
      .bind(account.id)
      .all<SavedTxRow>();
    return json({ txs: rows.results });
  }

  // POST /api/txs — record a real submitted Stellar Testnet transaction hash
  if (method === "POST" && path === "/api/txs") {
    const body = await readJsonBody<{ txHash?: string; kind?: string; summary?: string }>(request);
    const txHash = typeof body?.txHash === "string" ? body.txHash.trim().toLowerCase() : "";
    const kind = typeof body?.kind === "string" ? body.kind.trim().slice(0, 40) : "";
    const summary = typeof body?.summary === "string" ? body.summary.trim().slice(0, 140) : "";

    if (!/^[0-9a-f]{64}$/.test(txHash)) {
      return json({ error: "Invalid 64-character hex Stellar transaction hash" }, 400);
    }
    if (!kind || !summary) {
      return json({ error: "Missing transaction kind or summary" }, 400);
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO saved_txs (account_id, tx_hash, kind, summary, created_at) VALUES (?, ?, ?, ?, ?)"
    )
      .bind(account.id, txHash, kind, summary, nowIso)
      .run();

    const rows = await env.DB.prepare(
      "SELECT id, account_id, tx_hash, kind, summary, created_at FROM saved_txs WHERE account_id = ? ORDER BY id DESC LIMIT 30"
    )
      .bind(account.id)
      .all<SavedTxRow>();
    return json({ ok: true, txs: rows.results }, 201);
  }

  // POST /api/auth/logout-all — revoke every active session for this wallet across all devices
  if (method === "POST" && path === "/api/auth/logout-all") {
    const res = await env.DB.prepare("DELETE FROM sessions WHERE account_id = ?")
      .bind(account.id)
      .run();
    const revokedCount = Number(res.meta?.changes ?? 0);
    return json({ ok: true, revokedCount }, 200, [buildSessionCookie("", request, 0)]);
  }

  // GET /api/labels — list per-wallet custom vault labels & notes
  if (method === "GET" && path === "/api/labels") {
    const rows = await env.DB.prepare(
      "SELECT id, account_id, target_address, label, note, created_at, updated_at FROM vault_labels WHERE account_id = ? ORDER BY updated_at DESC, id DESC LIMIT 50"
    )
      .bind(account.id)
      .all<VaultLabelRow>();
    return json({ labels: rows.results });
  }

  // PUT /api/labels — create or update a personal label & note for a vault/address (per-wallet isolated)
  if (method === "PUT" && path === "/api/labels") {
    const body = await readJsonBody<{ targetAddress?: string; label?: string; note?: string }>(request);
    const targetAddress = typeof body?.targetAddress === "string" ? body.targetAddress.trim().toUpperCase() : "";
    const label = typeof body?.label === "string" ? body.label.trim().slice(0, 48) : "";
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 160) : "";

    if (!isValidStellarTargetAddress(targetAddress)) {
      return json({ error: "Enter a valid Stellar vault (C...) or account (G...) address" }, 400);
    }
    if (!label) {
      return json({ error: "Enter a short label (1–48 characters)" }, 400);
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO vault_labels (account_id, target_address, label, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_id, target_address) DO UPDATE SET
         label = excluded.label,
         note = excluded.note,
         updated_at = excluded.updated_at`
    )
      .bind(account.id, targetAddress, label, note, nowIso, nowIso)
      .run();

    const rows = await env.DB.prepare(
      "SELECT id, account_id, target_address, label, note, created_at, updated_at FROM vault_labels WHERE account_id = ? ORDER BY updated_at DESC, id DESC LIMIT 50"
    )
      .bind(account.id)
      .all<VaultLabelRow>();
    return json({ ok: true, labels: rows.results }, 200);
  }

  // DELETE /api/labels — delete one of this wallet's own saved vault labels
  if (method === "DELETE" && path === "/api/labels") {
    let targetAddress = (url.searchParams.get("targetAddress") || "").trim().toUpperCase();
    if (!targetAddress) {
      const body = await readJsonBody<{ targetAddress?: string }>(request);
      targetAddress = typeof body?.targetAddress === "string" ? body.targetAddress.trim().toUpperCase() : "";
    }
    if (!isValidStellarTargetAddress(targetAddress)) {
      return json({ error: "Enter a valid Stellar vault (C...) or account (G...) address" }, 400);
    }
    const del = await env.DB.prepare(
      "DELETE FROM vault_labels WHERE account_id = ? AND target_address = ?"
    )
      .bind(account.id, targetAddress)
      .run();
    if (!del.meta || del.meta.changes === 0) {
      return json({ error: "Saved label not found for this wallet" }, 404);
    }
    const rows = await env.DB.prepare(
      "SELECT id, account_id, target_address, label, note, created_at, updated_at FROM vault_labels WHERE account_id = ? ORDER BY updated_at DESC, id DESC LIMIT 50"
    )
      .bind(account.id)
      .all<VaultLabelRow>();
    return json({ ok: true, labels: rows.results }, 200);
  }

  // PATCH /api/preferences
  if (method === "PATCH" && path === "/api/preferences") {
    const body = await readJsonBody<{ theme?: string }>(request);
    const theme = body?.theme === "light" ? "light" : body?.theme === "dark" ? "dark" : null;
    if (!theme) return json({ error: "Theme must be 'dark' or 'light'" }, 400);
    const nowIso = new Date().toISOString();
    await env.DB.prepare("UPDATE accounts SET theme = ?, updated_at = ? WHERE id = ?")
      .bind(theme, nowIso, account.id)
      .run();
    return json({ ok: true, theme }, 200, [buildThemeCookie(theme, request)]);
  }

  return json({ error: "Not found" }, 404);
}

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  return handleApiRequest(context.request, context.env);
}
