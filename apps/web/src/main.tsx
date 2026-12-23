import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import "./tokens.css";
import "./styles.css";

const storedTheme = window.localStorage.getItem("cairn-theme");
document.documentElement.setAttribute("data-theme", storedTheme === "dark" ? "dark" : "light");

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root");
}

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
