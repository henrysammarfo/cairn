import { useEffect, useRef, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
import { AppWorkspace } from "./pages/AppWorkspace";
import { DocsPortal } from "./pages/DocsPortal";
import {
  ArchitecturePage,
  ChangelogPage,
  NotFoundPage,
  PricingPage,
  PrivacyPage,
  SecurityPage,
  TermsPage,
} from "./pages/MarketingPages";
import { WalletModal } from "./components/WalletModal";
import { ToastProvider } from "./components/Toast";
import { api, type Theme } from "./lib/api";
import { WalletProvider, useWallet } from "./lib/wallet";

function readThemeCookie(): Theme {
  if (typeof document === "undefined") return "dark";
  const m = document.cookie.match(/(?:^|;\s*)cairn_theme=(dark|light)/);
  return m && m[1] === "light" ? "light" : "dark";
}

function writeThemeCookie(theme: Theme) {
  if (typeof document === "undefined") return;
  document.cookie = `cairn_theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppShell() {
  const { account } = useWallet();
  const [theme, setTheme] = useState<Theme>(() => readThemeCookie());
  const lastSyncedAccountIdRef = useRef<string | null>(null);

  // Cross-device persistence: when a wallet signs in (or restores session on a new device),
  // immediately apply the theme saved in Cloudflare D1 for that wallet.
  useEffect(() => {
    if (!account) {
      lastSyncedAccountIdRef.current = null;
      return;
    }
    if (lastSyncedAccountIdRef.current !== account.id) {
      lastSyncedAccountIdRef.current = account.id;
      if (account.theme === "light" || account.theme === "dark") {
        setTheme(account.theme);
      }
    }
  }, [account]);

  useEffect(() => {
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(theme);
    writeThemeCookie(theme);
  }, [theme]);

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (account) {
      api.saveTheme(next).catch(() => {});
    }
  };

  return (
    <>
      <ScrollToTop />
      <WalletModal />
      <Routes>
        <Route path="/" element={<LandingPage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/app" element={<AppWorkspace theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/app/*" element={<AppWorkspace theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/docs" element={<DocsPortal theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/docs/*" element={<DocsPortal theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/architecture" element={<ArchitecturePage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/security" element={<SecurityPage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/pricing" element={<PricingPage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/changelog" element={<ChangelogPage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/privacy" element={<PrivacyPage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/terms" element={<TermsPage theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="*" element={<NotFoundPage theme={theme} onToggleTheme={toggleTheme} />} />
      </Routes>
    </>
  );
}

export function App() {
  return (
    <ToastProvider>
      <WalletProvider>
        <AppShell />
      </WalletProvider>
    </ToastProvider>
  );
}

export default App;
