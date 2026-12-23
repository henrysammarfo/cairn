import { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
import {
  ArchitecturePage,
  ChangelogPage,
  PricingPage,
  PrivacyPage,
  SecurityPage,
  TermsPage,
} from "./pages/MarketingPages";
import { DocsPortal } from "./pages/DocsPortal";
import { AppWorkspace } from "./pages/AppWorkspace";
import { readThemeCookie, writeThemeCookie, type Theme } from "./lib/api";

export function App() {
  const [theme, setTheme] = useState<Theme>(() => readThemeCookie());

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(theme);
    writeThemeCookie(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const syncTheme = useCallback((next: Theme) => {
    setTheme(next);
  }, []);

  return (
    <Routes>
      <Route path="/" element={<LandingPage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/architecture" element={<ArchitecturePage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/security" element={<SecurityPage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/pricing" element={<PricingPage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/changelog" element={<ChangelogPage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/privacy" element={<PrivacyPage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/terms" element={<TermsPage theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/docs" element={<DocsPortal theme={theme} onToggleTheme={toggleTheme} />} />
      <Route path="/docs/*" element={<DocsPortal theme={theme} onToggleTheme={toggleTheme} />} />
      <Route
        path="/app/*"
        element={
          <AppWorkspace theme={theme} onToggleTheme={toggleTheme} onSyncTheme={syncTheme} />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
