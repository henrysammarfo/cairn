import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
// Route-level code splitting: the landing page no longer downloads the Stellar SDK,
// wallet kit, or docs content. Each route chunk loads on navigation.
const AppWorkspace = lazy(() => import("./pages/AppWorkspace").then((m) => ({ default: m.AppWorkspace })));
const DocsPortal = lazy(() => import("./pages/DocsPortal").then((m) => ({ default: m.DocsPortal })));
const ArchitecturePage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.ArchitecturePage })));
const SecurityPage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.SecurityPage })));
const PricingPage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.PricingPage })));
const ChangelogPage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.ChangelogPage })));
const PrivacyPage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.TermsPage })));
const NotFoundPage = lazy(() => import("./pages/MarketingPages").then((m) => ({ default: m.NotFoundPage })));
import { WalletModal } from "./components/WalletModal";
import { ToastProvider } from "./components/Toast";
import { api, readThemeCookie, writeThemeCookie, type Theme } from "./lib/api";
import { WalletProvider, useWallet } from "./lib/wallet";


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
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#FFFFFF" : "#000000");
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
      <Suspense fallback={<div className="route-loading" role="status" aria-live="polite">Loading…</div>}>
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
      </Suspense>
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
