import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@cairn/sdk": fileURLToPath(new URL("../../packages/sdk/src/index.ts", import.meta.url)),
    },
  },
  build: {
    // Transpile newer syntax for Safari/WebKit 15+. BigInt stays native (supported by both).
    target: ["es2020", "safari15"],
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep Vite's dynamic-import preload helper in the always-loaded React chunk so the
          // entry never statically pulls the heavy Stellar SDK chunk just for this helper.
          if (id.includes("preload-helper")) {
            return "react-vendor";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom") || id.includes("node_modules/react-router")) {
            return "react-vendor";
          }
          if (id.includes("node_modules/@stellar-wallets-kit") || id.includes("node_modules/@stellar/varial-sdk") || id.includes("node_modules/@stellar/freighter-api")) {
            return "wallets-vendor";
          }
          if (id.includes("node_modules/@stellar/stellar-sdk") || id.includes("node_modules/@stellar/stellar-base")) {
            return "stellar-vendor";
          }
          if (id.includes("src/data/docsContent")) {
            return "docs-content";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 4173,
  },
});
