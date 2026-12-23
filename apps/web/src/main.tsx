import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./tokens.css";
import "./styles.css";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";

declare global {
  interface Window {
    __CAIRN_MOUNTED__?: boolean;
  }
}

const rootEl = document.getElementById("root")!;
// Clear the boot fallback if it appeared during a slow start but the app recovered.
const bootFallback = document.getElementById("cairn-boot-fallback");
if (bootFallback && bootFallback.parentNode === rootEl) rootEl.removeChild(bootFallback);

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);

window.__CAIRN_MOUNTED__ = true;
