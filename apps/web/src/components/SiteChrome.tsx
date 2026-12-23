import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { CairnLogo } from "./Logo";
import { Icon } from "./Icons";
import type { Theme } from "../lib/api";

export function SiteNav({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`site-nav ${scrolled ? "is-scrolled" : ""}`}>
      <div className="site-nav-in">
        <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <CairnLogo size={24} />
          <span>Cairn</span>
        </Link>

        <nav className="site-nav-links" aria-label="Main navigation">
          <NavLink to="/architecture" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
            Product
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
          <Link to="/app" className="btn pri sm">
            Open app
          </Link>
          <button
            type="button"
            className="icon-btn mobile-menu-btn"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
          >
            <Icon name={menuOpen ? "x" : "menu"} size={19} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-drawer fade-in">
          <Link to="/architecture" className="mobile-drawer-link" onClick={() => setMenuOpen(false)}>
            Product &amp; Architecture
          </Link>
          <Link to="/security" className="mobile-drawer-link" onClick={() => setMenuOpen(false)}>
            Security
          </Link>
          <Link to="/docs" className="mobile-drawer-link" onClick={() => setMenuOpen(false)}>
            Documentation
          </Link>
          <Link to="/pricing" className="mobile-drawer-link" onClick={() => setMenuOpen(false)}>
            Pricing
          </Link>
          <Link to="/changelog" className="mobile-drawer-link" onClick={() => setMenuOpen(false)}>
            Changelog
          </Link>
          <div className="mobile-drawer-cta">
            <Link to="/app" className="btn pri" style={{ width: "100%" }} onClick={() => setMenuOpen(false)}>
              Open live Testnet app
            </Link>
          </div>
        </div>
      )}
    </header>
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
            Partial-share treasury locking, scoped helpers, and live fleet upgrades on Stellar Protocol 30.
          </p>
          <div className="footer-status">
            <span className="status-dot" />
            <span>Stellar Protocol 30 Testnet · 6 contracts live</span>
          </div>
        </div>

        <div className="footer-col">
          <h4>Product</h4>
          <Link to="/app">Open live Testnet app</Link>
          <Link to="/architecture">Architecture</Link>
          <Link to="/security">Security</Link>
          <Link to="/pricing">Pricing</Link>
        </div>

        <div className="footer-col">
          <h4>Developers</h4>
          <Link to="/docs">Documentation</Link>
          <Link to="/docs/quickstart">2-minute quickstart</Link>
          <Link to="/docs/reference/contracts">Contract reference</Link>
          <Link to="/docs/reference/api">API reference</Link>
        </div>

        <div className="footer-col">
          <h4>Resources</h4>
          <Link to="/docs/security/sessions-and-isolation">Sessions &amp; cookies</Link>
          <Link to="/docs/security/attack-proofs">Live attack proofs</Link>
          <Link to="/changelog">Changelog</Link>
          <a href="https://github.com/henrysammarfo/cairn" target="_blank" rel="noreferrer">
            GitHub repository <Icon name="arrowUpRight" size={13} />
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
        <span>100% live Stellar Protocol 30 Testnet · zero mocks, zero real-money deposits.</span>
      </div>
    </footer>
  );
}
