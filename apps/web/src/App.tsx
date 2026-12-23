import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api, readThemeCookie, writeThemeCookie, type Theme } from "./lib/api";
import { WalletProvider } from "./lib/wallet";
import { WalletModal } from "./components/WalletModal";
import { ToastProvider } from "./components/Toast";
import { LandingPage } from "./pages/LandingPage";
import { AppWorkspace } from "./pages/AppWorkspace";
import { DocsPortal } from "./pages/DocsPortal";
import {
  ArchitecturePage,
  ChangelogPage,
  PricingPage,
  PrivacyPage,
  SecurityPage,
  TermsPage,
} from "./pages/MarketingPages";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  const [theme, setTheme] = useState<Theme>(() => readThemeCookie());

  useEffect(() => {
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(theme);
    writeThemeCookie(theme);
  }, [theme]);

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    api.saveTheme(next).catch(() => {});
  };

  return (
    <ToastProvider>
    <WalletProvider>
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </WalletProvider>
    </ToastProvider>
  );
}

export default App;
