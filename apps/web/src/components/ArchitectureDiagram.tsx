import { useState } from "react";

interface DiagramNode {
  id: string;
  label: string;
  sub: string;
  detail: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const SYSTEM_PLAIN_NODES: DiagramNode[] = [
  {
    id: "wallet",
    label: "Any Stellar Wallet",
    sub: "Varial · xBull · Albedo",
    detail: "Connect Varial (formerly Freighter), xBull, Albedo, Rabet, LOBSTR, or any compatible Stellar wallet. Your private keys never leave your wallet.",
    x: 24,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "app",
    label: "Cairn Web & Sessions",
    sub: "Zero browser storage",
    detail: "Sign in once with your wallet. Cairn stores only an encrypted session cookie and your confirmed transaction links—never private keys or fake balances.",
    x: 244,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "vault",
    label: "Treasury Vault",
    sub: "Partial lock · Helpers",
    detail: "Lock only the exact share a loan needs while the rest of your treasury stays free to pay vendors, run payroll, or move funds normally.",
    x: 464,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "guard",
    label: "Safety Rules",
    sub: "Dual lock · Verified buyers",
    detail: "Every transfer checks both the locked share and your active access version. Only verified buyers can close an underwater loan.",
    x: 684,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "ledger",
    label: "Live Stellar Network",
    sub: "Real on-chain state",
    detail: "Every balance, lock, helper limit, and safety check reads and settles directly on Stellar Testnet with public explorer links.",
    x: 244,
    y: 184,
    w: 400,
    h: 66,
  },
];

const SYSTEM_TECH_NODES: DiagramNode[] = [
  {
    id: "wallet",
    label: "Stellar Wallets Kit V3",
    sub: "Varial · xBull · Albedo",
    detail: "Memory-only Kit instance (@stellar-wallets-kit/core + modules) signs SEP-0043 challenges and Soroban transactions with zero localStorage.",
    x: 24,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "app",
    label: "Pages Functions + D1",
    sub: "SHA-256 HttpOnly sessions",
    detail: "Cloudflare Pages API issues single-use Ed25519 nonces, verifies signatures, sets HttpOnly cookies, and records real saved_txs in D1.",
    x: 244,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "vault",
    label: "Factory & Vault Fleet",
    sub: "cairn_factory · account_v2",
    detail: "CAP-85 external-reference vaults share one beacon WASM hash for atomic fleet upgrades, while pinned vaults stay isolated until opted in.",
    x: 464,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "guard",
    label: "Lien & RWA Guards",
    sub: "cairn_lien v2 · rwa_token",
    detail: "Dual-layer frozen tranche checks prevent overspending collateral; CAP-86 storage reads v1 liens seamlessly after v2 upgrades; KYC guard blocks unauthorized liquidators.",
    x: 684,
    y: 44,
    w: 176,
    h: 82,
  },
  {
    id: "ledger",
    label: "Stellar Protocol 30 Testnet RPC",
    sub: "soroban-testnet.stellar.org · 6 live contracts",
    detail: "Direct Soroban RPC simulation and submission for every read, vault deployment, O(1) epoch bump, freeze toggle, and live adversarial check.",
    x: 244,
    y: 184,
    w: 400,
    h: 66,
  },
];

const REVOCATION_NODES: DiagramNode[] = [
  {
    id: "owner",
    label: "Vault Owner",
    sub: "Calls bump_epoch()",
    detail: "A single owner-signed call increments the vault's monotonic epoch counter in O(1) storage cost—no loop over active helpers.",
    x: 24,
    y: 52,
    w: 180,
    h: 84,
  },
  {
    id: "epoch",
    label: "Epoch Counter +1",
    sub: "epoch: N -> N + 1",
    detail: "Every delegate role stores the epoch it was granted under plus the pinned contract WASM hash.",
    x: 252,
    y: 52,
    w: 180,
    h: 84,
  },
  {
    id: "delegate",
    label: "Prior Helper Call",
    sub: "epoch < current OR stale hash",
    detail: "Any helper key issued before the reset—or pinned to an older WASM hash after a beacon swap—fails verification immediately on-chain.",
    x: 480,
    y: 52,
    w: 196,
    h: 84,
  },
  {
    id: "result",
    label: "Blocked On-Chain",
    sub: "Zero funds moved",
    detail: "Contract rejects the transaction before touching balances, leaving both locked collateral and liquid treasury intact.",
    x: 720,
    y: 52,
    w: 152,
    h: 84,
  },
];

export function ArchitectureDiagram({
  variant = "system",
  mode = "plain",
  caption,
}: {
  variant?: "system" | "revocation";
  mode?: "plain" | "technical";
  caption?: string;
}) {
  const nodes =
    variant === "revocation"
      ? REVOCATION_NODES
      : mode === "technical"
        ? SYSTEM_TECH_NODES
        : SYSTEM_PLAIN_NODES;

  const [selectedId, setSelectedId] = useState<string>(nodes[0]!.id);
  const activeNode = nodes.find((n) => n.id === selectedId) || nodes[0]!;

  return (
    <div className="arch-diagram-card">
      <div className="arch-diagram-head">
        <span className="arch-diagram-label">
          {variant === "revocation"
            ? "O(1) Epoch Revocation & Upgrade Guard"
            : mode === "technical"
              ? "System Architecture — Contracts, Sessions & RPC"
              : "How Cairn connects your wallet, vault, and Stellar"}
        </span>
        <span className="arch-diagram-hint">Click any block to inspect</span>
      </div>

      <div className="arch-diagram-scroll">
        {variant === "system" ? (
          <svg
            className="arch-svg"
            viewBox="0 0 884 276"
            role="img"
            aria-label="Cairn architecture flow diagram"
          >
            <defs>
              <marker
                id="cairn-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            </defs>

            {/* Connecting arrows between top row */}
            <line x1="200" y1="85" x2="240" y2="85" className="arch-edge" markerEnd="url(#cairn-arrow)" />
            <line x1="420" y1="85" x2="460" y2="85" className="arch-edge" markerEnd="url(#cairn-arrow)" />
            <line x1="640" y1="85" x2="680" y2="85" className="arch-edge" markerEnd="url(#cairn-arrow)" />

            {/* Return / settlement paths to Stellar ledger */}
            <path d="M 332 126 L 332 180" className="arch-edge dashed" markerEnd="url(#cairn-arrow)" />
            <path d="M 552 126 L 552 180" className="arch-edge" markerEnd="url(#cairn-arrow)" />
            <path d="M 772 126 L 772 217 L 648 217" className="arch-edge" markerEnd="url(#cairn-arrow)" />
            <path d="M 244 217 L 112 217 L 112 130" className="arch-edge dashed" markerEnd="url(#cairn-arrow)" />

            {/* Edge labels */}
            <text x="112" y="238" textAnchor="middle" className="arch-edge-text">
              {mode === "technical" ? "Signed XDR & live reads" : "Live balance updates"}
            </text>
            <text x="720" y="238" textAnchor="middle" className="arch-edge-text">
              {mode === "technical" ? "Verified state proofs" : "On-chain settlement"}
            </text>

            {nodes.map((node) => {
              const isSelected = node.id === activeNode.id;
              return (
                <g
                  key={node.id}
                  className={`arch-node ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(node.id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                >
                  <rect x={node.x} y={node.y} width={node.w} height={node.h} rx="10" />
                  <text x={node.x + node.w / 2} y={node.y + (node.h > 70 ? 34 : 28)} textAnchor="middle" className="arch-node-title">
                    {node.label}
                  </text>
                  <text x={node.x + node.w / 2} y={node.y + (node.h > 70 ? 56 : 48)} textAnchor="middle" className="arch-node-sub">
                    {node.sub}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <svg
            className="arch-svg"
            viewBox="0 0 896 184"
            role="img"
            aria-label="O(1) epoch revocation flow diagram"
          >
            <defs>
              <marker
                id="cairn-arrow-rev"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            </defs>

            <line x1="204" y1="94" x2="248" y2="94" className="arch-edge" markerEnd="url(#cairn-arrow-rev)" />
            <line x1="432" y1="94" x2="476" y2="94" className="arch-edge" markerEnd="url(#cairn-arrow-rev)" />
            <line x1="676" y1="94" x2="716" y2="94" className="arch-edge" markerEnd="url(#cairn-arrow-rev)" />

            {nodes.map((node) => {
              const isSelected = node.id === activeNode.id;
              return (
                <g
                  key={node.id}
                  className={`arch-node ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(node.id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                >
                  <rect x={node.x} y={node.y} width={node.w} height={node.h} rx="10" />
                  <text x={node.x + node.w / 2} y={node.y + 36} textAnchor="middle" className="arch-node-title">
                    {node.label}
                  </text>
                  <text x={node.x + node.w / 2} y={node.y + 58} textAnchor="middle" className="arch-node-sub">
                    {node.sub}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <div className="arch-diagram-detail">
        <strong>{activeNode.label}:</strong> <span>{activeNode.detail}</span>
      </div>
      {caption && <p className="arch-diagram-caption">{caption}</p>}
    </div>
  );
}
