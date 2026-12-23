import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Icon } from "./Icons";

export type ToastKind = "ok" | "err" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  text: string;
}

interface ToastContextValue {
  push: (kind: ToastKind, text: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const AUTO_DISMISS_MS = 4500;
const MAX_VISIBLE = 3;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t !== undefined) {
      window.clearTimeout(t);
      timers.current.delete(id);
    }
    setItems((xs) => xs.filter((x) => x.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, text: string) => {
      const id = ++seq.current;
      setItems((xs) => {
        // Collapse an identical message that is already showing.
        const kept = xs.filter((x) => x.text !== text);
        return [...kept, { id, kind, text }].slice(-MAX_VISIBLE);
      });
      const timer = window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timers.current.set(id, timer);
    },
    [dismiss]
  );

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-relevant="additions" role="region" aria-label="Notifications">
        {items.map((t) => (
          <div key={t.id} className={`toast-card is-${t.kind}`} role="status">
            <span className="toast-icon" aria-hidden="true">
              <Icon name={t.kind === "ok" ? "checkCircle" : t.kind === "err" ? "alertCircle" : "wallet"} size={16} />
            </span>
            <span className="toast-text">{t.text}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismiss(t.id)}
              aria-label="Close notification"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

/**
 * Turns any wallet / network error into one short, plain-English sentence.
 * Never surfaces raw SDK messages, stack traces, or hex error codes.
 */
export function plainError(e: unknown, fallback: string): string {
  const raw =
    e instanceof Error
      ? e.message
      : typeof e === "string"
        ? e
        : e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string"
          ? String((e as { message: string }).message)
          : "";
  const m = raw.toLowerCase();
  if (!m) return fallback;
  if (/reject|declin|cancel|denied|closed|dismiss/.test(m)) return "You cancelled the request in your wallet.";
  if (/insufficient|underfunded|not funded|account not found|balance too low|op_underfunded/.test(m))
    return "This wallet needs test XLM first. Click Get 10,000 test XLM, then try again.";
  if (/not installed|not available|not connected|no wallet/.test(m))
    return "That wallet isn't available in this browser. Try Albedo, which works right in your browser.";
  if (/popup|blocked/.test(m)) return "Your browser blocked the wallet window. Allow pop-ups and try again.";
  if (/network|fetch|timeout|timed out|offline|econn/.test(m))
    return "Could not reach Stellar Testnet. Check your connection and try again.";
  if (/rate|too many|429/.test(m)) return "Too many requests right now. Please wait a moment and try again.";
  // Anything that looks technical (hex codes, contract errors, long dumps) gets the plain fallback.
  if (/0x[0-9a-f]{4,}|error\(|hosterror|contract|wasm|xdr|rpc|#\d+|\{\s*"|\n/.test(m) || raw.length > 120) return fallback;
  return raw;
}
