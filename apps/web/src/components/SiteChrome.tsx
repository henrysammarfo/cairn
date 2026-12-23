import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { CairnLogo } from "./Logo";
import { Icon } from "./Icons";
import { SlideDrawer } from "./SlideDrawer";
import { useWallet } from "../lib/wallet";
import { shortHash } from "../data/testnet";
import type { Theme } from "../lib/api";

export function SiteNav({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { account, walletName, openModal } = useWallet();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header className={`site-nav ${scrolled ? "is-scrolled" : ""}`}>
        <div className="site-nav-in">
          <Link to="/" className="brand" onClick={() => setDrawerOpen(false)}>
            <CairnLogo size={24} />
            <span>Cairn</span>
          </Link>

          <nav className="site-nav-links" aria-label="Main navigation">
            <NavLink to="/architecture" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              How it works
            </NavLink>
            <NavLink to="/security" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              Security
            </NavLink>
            <NavLink to="/docs" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              Docs
            </NavLink>
            <NavLink to="/pricing" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              Pricing
            </NavLink>
          </nav>

          <div className="site-nav-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            </button>

            <button
              type="button"
              className="btn ghost sm nav-wallet-btn"
              onClick={openModal}
            >
              <Icon name="wallet" size={14} />
              <span>
                {account
                  ? shortHash(account.walletAddress, 4, 4)
                  : "Connect wallet"}
              </span>
            </button>

            <Link to="/app" className="btn pri sm nav-open-btn">
              Open app
            </Link>

            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
            >
              <Icon name="menu" size={19} />
            </button>
          </div>
        </div>
      </header>

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        side="right"
        headerSlot={
          <Link to="/" className="brand" onClick={() => setDrawerOpen(false)}>
            <CairnLogo size={22} />
            <span>Cairn</span>
          </Link>
        }
        footerSlot={
          <div className="drawer-foot-stack">
            <button
              type="button"
              className="btn ghost"
              style={{ width: "100%" }}
              onClick={() => {
                setDrawerOpen(false);
                openModal();
              }}
            >
              <Icon name="wallet" size={15} />
              <span>
                {account
                  ? `${walletName || "Wallet"} · ${shortHash(account.walletAddress, 4, 4)}`
                  : "Connect wallet"}
              </span>
            </button>
            <Link
              to="/app"
              className="btn pri"
              style={{ width: "100%" }}
              onClick={() => setDrawerOpen(false)}
            >
              Open app
            </Link>
          </div>
        }
      >
        <div className="drawer-nav-group">
          <Link to="/architecture" className="drawer-nav-link" onClick={() => setDrawerOpen(false)}>
            <span>How it works</span>
            <Icon name="chevronRight" size={16} />
          </Link>
          <Link to="/security" className="drawer-nav-link" onClick={() => setDrawerOpen(false)}>
            <span>Security</span>
            <Icon name="chevronRight" size={16} />
          </Link>
          <Link to="/docs" className="drawer-nav-link" onClick={() => setDrawerOpen(false)}>
            <span>Docs</span>
            <Icon name="chevronRight" size={16} />
          </Link>
          <Link to="/pricing" className="drawer-nav-link" onClick={() => setDrawerOpen(false)}>
            <span>Pricing</span>
            <Icon name="chevronRight" size={16} />
          </Link>
          <Link to="/changelog" className="drawer-nav-link" onClick={() => setDrawerOpen(false)}>
            <span>Changelog</span>
            <Icon name="chevronRight" size={16} />
          </Link>
        </div>

        <div className="drawer-section-divider" />

        <div className="drawer-pref-row">
          <span>Appearance</span>
          <button type="button" className="btn ghost sm" onClick={onToggleTheme}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={14} />
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
        </div>
      </SlideDrawer>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-in">
        <div className="footer-brand-col">
          <Link to="/" className="brand">
            <CairnLogo size={22} />
            <span>Cairn</span>
          </Link>
          <p className="footer-mission">
            Lock only the part of your treasury a loan needs, set clear helper spending limits, and keep the rest moving on Stellar.
          </p>
          <div className="footer-status">
            <span className="status-dot" />
            <span>Live on Stellar Testnet · 6 verified contracts</span>
          </div>
        </div>

        <div className="footer-col">
          <h4>Product</h4>
          <Link to="/app">Open app</Link>
          <Link to="/architecture">How it works</Link>
          <Link to="/security">Security</Link>
          <Link to="/pricing">Pricing</Link>
        </div>

        <div className="footer-col">
          <h4>Developers</h4>
          <Link to="/docs">Documentation</Link>
          <Link to="/docs/quickstart">Quickstart</Link>
          <Link to="/docs/reference/contracts">Contract reference</Link>
          <Link to="/docs/reference/api">API reference</Link>
        </div>

        <div className="footer-col">
          <h4>Resources</h4>
          <Link to="/docs/security/sessions-and-isolation">Privacy &amp; sessions</Link>
          <Link to="/docs/security/attack-proofs">Safety proofs</Link>
          <Link to="/changelog">Changelog</Link>
          <a href="https://github.com/henrysammarfo/cairn" target="_blank" rel="noreferrer">
            GitHub <Icon name="arrowUpRight" size={13} />
          </a>
        </div>

        <div className="footer-col">
          <h4>Legal</h4>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms of use</Link>
        </div>
      </div>

      <div className="site-footer-bottom">
        <span>© 2026 Cairn. Open-source MIT license.</span>
        <span>Live on Stellar Testnet · zero fake balances, zero real-money deposits.</span>
      </div>
    </footer>
  );
}
