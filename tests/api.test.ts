import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  buildStellarAuthTransactionXdr,
  handleApiRequest,
  sha256Hex,
  verifyStellarAuthTransactionSignature,
  type D1DatabaseLike,
  type D1PreparedStatementLike,
} from "../apps/web/functions/api/[[path]].ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL = readFileSync(resolve(__dirname, "../db/schema.sql"), "utf8");
const ORIGIN = "https://cairn-c8q.pages.dev";

class SqliteD1Shim implements D1DatabaseLike {
  db: DatabaseSync;
  constructor() {
    this.db = new DatabaseSync(":memory:");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA_SQL);
  }
  prepare(query: string): D1PreparedStatementLike {
    const sqlite = this.db;
    let params: unknown[] = [];
    const stmt: D1PreparedStatementLike = {
      bind(...values: unknown[]) {
        params = values;
        return stmt;
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const row = sqlite.prepare(query).get(...(params as any[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
        const rows = sqlite.prepare(query).all(...(params as any[])) as T[];
        return { results: rows };
      },
      async run() {
        const info = sqlite.prepare(query).run(...(params as any[]));
        return {
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
    return stmt;
  }
}

function encodeStellarPublicKey(pubkey32: Uint8Array): string {
  const payload = new Uint8Array(33);
  payload[0] = 0x30;
  payload.set(pubkey32, 1);
  let crc = 0x0000;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload[i]! << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  const full = new Uint8Array(35);
  full.set(payload, 0);
  full[33] = crc & 0xff;
  full[34] = (crc >>> 8) & 0xff;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < full.length; i++) {
    value = (value << 8) | full[i]!;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

function extractCookie(res: Response, name: string): string | null {
  for (const raw of res.headers.getSetCookie()) {
    if (raw.startsWith(`${name}=`)) return raw.split(";")[0]!;
  }
  return null;
}

function extractRawCookieLine(res: Response, name: string): string | null {
  for (const raw of res.headers.getSetCookie()) {
    if (raw.startsWith(`${name}=`)) return raw;
  }
  return null;
}

async function signInFreshWallet(db: SqliteD1Shim) {
  const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const walletAddress = encodeStellarPublicKey(pubRaw);

  const chRes = await handleApiRequest(
    new Request(`${ORIGIN}/api/auth/challenge`, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress }),
    }),
    { DB: db }
  );
  assert.equal(chRes.status, 200);
  const { nonce, message } = (await chRes.json()) as { nonce: string; message: string };

  const prefixed = new TextEncoder().encode("Stellar Signed Message:\n" + message);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", prefixed));
  const sigBuf = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, digest));
  const signature = Buffer.from(sigBuf).toString("base64");

  const verRes = await handleApiRequest(
    new Request(`${ORIGIN}/api/auth/verify`, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress, nonce, signature }),
    }),
    { DB: db }
  );
  return { walletAddress, nonce, signature, verRes };
}

describe("Cairn Live-Only D1 Auth, Session, Isolation & Friendbot API", () => {
  let db: SqliteD1Shim;
  beforeEach(() => {
    db = new SqliteD1Shim();
  });

  it("returns /api/health with security headers", async () => {
    const res = await handleApiRequest(new Request(`${ORIGIN}/api/health`), { DB: db });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(res.headers.get("X-Frame-Options"), "DENY");
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    const data = (await res.json()) as any;
    assert.equal(data.ok, true);
    assert.equal(data.protocol, 30);
  });

  it("rejects CSRF missing or cross-site Origin on mutations", async () => {
    const bad = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/challenge`, {
        method: "POST",
        headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: "GABC" }),
      }),
      { DB: db }
    );
    assert.equal(bad.status, 403);
  });

  it("authenticates SEP-0043 Ed25519 wallet, stores SHA-256 session hash, sets HttpOnly Secure SameSite=Lax cookie, and blocks nonce replay", async () => {
    const { walletAddress, nonce, signature, verRes } = await signInFreshWallet(db);
    assert.equal(verRes.status, 200);

    const cookieLine = extractRawCookieLine(verRes, "cairn_session");
    assert.ok(cookieLine);
    assert.match(cookieLine, /HttpOnly/);
    assert.match(cookieLine, /Secure/);
    assert.match(cookieLine, /SameSite=Lax/);

    const rawToken = cookieLine.split(";")[0]!.split("=")[1]!;
    assert.equal(db.db.prepare("SELECT id_hash FROM sessions WHERE id_hash = ?").get(rawToken), undefined);
    const hashed = await sha256Hex(rawToken);
    assert.ok(db.db.prepare("SELECT id_hash FROM sessions WHERE id_hash = ?").get(hashed));

    // Replay blocked
    const replay = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/verify`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress, nonce, signature }),
      }),
      { DB: db }
    );
    assert.equal(replay.status, 401);
  });

  it("isolates saved_txs strictly per authenticated wallet account and revokes sessions on logout", async () => {
    const a = await signInFreshWallet(db);
    const b = await signInFreshWallet(db);
    const cookieA = extractCookie(a.verRes, "cairn_session")!;
    const cookieB = extractCookie(b.verRes, "cairn_session")!;

    const realHash = "a23e32d9ed0b41a6d90467f84a51479189ea9caaac87fb0311ad01a6d9b05aa4";
    const postA = await handleApiRequest(
      new Request(`${ORIGIN}/api/txs`, {
        method: "POST",
        headers: { Origin: ORIGIN, Cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: realHash, kind: "deploy_account", summary: "Deployed Vault" }),
      }),
      { DB: db }
    );
    assert.equal(postA.status, 201);

    // Invalid tx hash rejected
    const badHash = await handleApiRequest(
      new Request(`${ORIGIN}/api/txs`, {
        method: "POST",
        headers: { Origin: ORIGIN, Cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: "not-a-hash", kind: "deploy", summary: "Bad" }),
      }),
      { DB: db }
    );
    assert.equal(badHash.status, 400);

    // Account B cannot see Account A's transactions
    const listB = await handleApiRequest(
      new Request(`${ORIGIN}/api/txs`, { headers: { Cookie: cookieB } }),
      { DB: db }
    );
    assert.equal(((await listB.json()) as any).txs.length, 0);

    // Logout revokes Account A
    const out = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/logout`, {
        method: "POST",
        headers: { Origin: ORIGIN, Cookie: cookieA },
      }),
      { DB: db }
    );
    assert.equal(out.status, 200);
    const after = await handleApiRequest(
      new Request(`${ORIGIN}/api/txs`, { headers: { Cookie: cookieA } }),
      { DB: db }
    );
    assert.equal(after.status, 401);
  });

  it("validates StrKey and proxies Friendbot faucet cleanly", async () => {
    const badAddr = await handleApiRequest(
      new Request(`${ORIGIN}/api/faucet`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: "INVALID" }),
      }),
      { DB: db }
    );
    assert.equal(badAddr.status, 400);

    const a = await signInFreshWallet(db);
    let calledUrl = "";
    const okFaucet = await handleApiRequest(
      new Request(`${ORIGIN}/api/faucet`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: a.walletAddress }),
      }),
      {
        DB: db,
        FRIENDBOT_FETCH: async (u: string) => {
          calledUrl = u;
          return new Response(JSON.stringify({ hash: "0".repeat(64) }), { status: 200 });
        },
      }
    );
    assert.equal(okFaucet.status, 200);
    assert.ok(calledUrl.includes(a.walletAddress));
  });

  it("SEP-0010 signTransaction fallback signs in Albedo/non-SEP-0043 wallets and rejects tampering", async () => {
    const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    const pubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
    const walletAddress = encodeStellarPublicKey(pubRaw);

    const chRes = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/challenge`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress }),
      }),
      { DB: db }
    );
    assert.equal(chRes.status, 200);
    const { nonce, transactionXdr } = (await chRes.json()) as {
      nonce: string;
      message: string;
      transactionXdr: string;
    };
    assert.ok(transactionXdr && transactionXdr.length > 80);

    // Helper: sign an unsigned TransactionEnvelope XDR with a WebCrypto Ed25519 keypair + passphrase
    async function signAuthTxXdr(
      unsignedXdr: string,
      signerPriv: CryptoKey,
      signerPub32: Uint8Array,
      passphrase = "Test SDF Network ; September 2015"
    ): Promise<string> {
      const bin = atob(unsignedXdr);
      const raw = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
      // Unsigned envelope = [ENVELOPE_TYPE_TX (4)] + [txBody] + [sigCount=0 (4)]
      const txBody = raw.subarray(4, raw.length - 4);
      const netId = new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(passphrase))
      );
      const tag = new Uint8Array([0, 0, 0, 2]);
      const tagged = new Uint8Array(netId.length + tag.length + txBody.length);
      tagged.set(netId, 0);
      tagged.set(tag, netId.length);
      tagged.set(txBody, netId.length + tag.length);
      const txHash = new Uint8Array(await crypto.subtle.digest("SHA-256", tagged));
      const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, signerPriv, txHash));
      const hint = signerPub32.subarray(28, 32);

      // Rebuild envelope with 1 DecoratedSignature: [4 type][txBody][4 count=1][4 hint][4 len=64][64 sig]
      const out = new Uint8Array(4 + txBody.length + 4 + 4 + 4 + 64);
      let off = 0;
      out.set(tag, off); off += 4;
      out.set(txBody, off); off += txBody.length;
      out.set(new Uint8Array([0, 0, 0, 1]), off); off += 4;
      out.set(hint, off); off += 4;
      out.set(new Uint8Array([0, 0, 0, 64]), off); off += 4;
      out.set(sig, off);
      let s = "";
      for (let i = 0; i < out.length; i++) s += String.fromCharCode(out[i]!);
      return btoa(s);
    }

    // 1. Wrong network passphrase (Mainnet instead of Testnet) -> rejected
    const mainnetSigned = await signAuthTxXdr(
      transactionXdr,
      kp.privateKey,
      pubRaw,
      "Public Global Stellar Network ; September 2015"
    );
    assert.equal(await verifyStellarAuthTransactionSignature(walletAddress, nonce, mainnetSigned), false);

    // 2. Wrong signer keypair -> rejected
    const attackerKp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    const attackerPub = new Uint8Array(await crypto.subtle.exportKey("raw", attackerKp.publicKey));
    const wrongSignerXdr = await signAuthTxXdr(transactionXdr, attackerKp.privateKey, attackerPub);
    assert.equal(await verifyStellarAuthTransactionSignature(walletAddress, nonce, wrongSignerXdr), false);

    // 3. Wrong nonce -> rejected
    const nowSec = Math.floor(Date.now() / 1000);
    const wrongNonceUnsigned = buildStellarAuthTransactionXdr(walletAddress, "deadbeef00000000deadbeef00000000", nowSec, nowSec + 300);
    const wrongNonceSigned = await signAuthTxXdr(wrongNonceUnsigned, kp.privateKey, pubRaw);
    assert.equal(await verifyStellarAuthTransactionSignature(walletAddress, nonce, wrongNonceSigned), false);

    // 4. Expired timeBounds -> rejected
    const expiredUnsigned = buildStellarAuthTransactionXdr(walletAddress, nonce, nowSec - 600, nowSec - 10);
    const expiredSigned = await signAuthTxXdr(expiredUnsigned, kp.privateKey, pubRaw);
    assert.equal(await verifyStellarAuthTransactionSignature(walletAddress, nonce, expiredSigned), false);

    // 5. Tampered XDR byte inside tx body -> rejected
    const validSigned = await signAuthTxXdr(transactionXdr, kp.privateKey, pubRaw);
    const tamperedBin = atob(validSigned);
    const tamperedBytes = new Uint8Array(tamperedBin.length);
    for (let i = 0; i < tamperedBin.length; i++) tamperedBytes[i] = tamperedBin.charCodeAt(i);
    tamperedBytes[41] ^= 0x01; // flip bit in fee
    let tStr = "";
    for (let i = 0; i < tamperedBytes.length; i++) tStr += String.fromCharCode(tamperedBytes[i]!);
    assert.equal(await verifyStellarAuthTransactionSignature(walletAddress, nonce, btoa(tStr)), false);

    // 6. Valid signedTxXdr succeeds via POST /api/auth/verify and sets HttpOnly session cookie
    const verifyRes = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/verify`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress, nonce, signedTxXdr: validSigned }),
      }),
      { DB: db }
    );
    assert.equal(verifyRes.status, 200);
    const verifyBody = (await verifyRes.json()) as { authenticated: boolean; account: { walletAddress: string } };
    assert.equal(verifyBody.authenticated, true);
    assert.equal(verifyBody.account.walletAddress, walletAddress);
    assert.ok(extractCookie(verifyRes, "cairn_session"));

    // 7. Replay of same signedTxXdr is rejected (single-use nonce)
    const replayRes = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/verify`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress, nonce, signedTxXdr: validSigned }),
      }),
      { DB: db }
    );
    assert.equal(replayRes.status, 401);
  });
});
