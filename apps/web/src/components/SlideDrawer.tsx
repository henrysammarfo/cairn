import React, { useEffect } from "react";
import { Icon } from "./Icons";

export function SlideDrawer({
  open,
  onClose,
  side = "right",
  title,
  headerSlot,
  footerSlot,
  children,
}: {
  open: boolean;
  onClose: () => void;
  side?: "left" | "right";
  title?: string;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div
      className={`drawer-root ${open ? "is-open" : ""}`}
      aria-hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-label={title || "Navigation menu"}
    >
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className={`drawer-panel is-${side}`}>
        <div className="drawer-head">
          <div className="drawer-head-left">
            {headerSlot || (title ? <span className="drawer-title">{title}</span> : null)}
          </div>
          <button
            type="button"
            className="icon-btn drawer-close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footerSlot && <div className="drawer-foot">{footerSlot}</div>}
      </aside>
    </div>
  );
}
