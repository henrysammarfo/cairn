import React from "react";

interface ErrorBoundaryState {
  error: Error | null;
}

/** Catches render errors anywhere below it and shows a readable card instead of a blank screen. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown) {
    // Keep a console trail for debugging without exposing anything sensitive.
    console.error("Cairn render error:", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="cairn-error-screen" role="alert">
        <div className="cairn-error-card">
          <h1>Something went wrong on this page</h1>
          <p>Your funds and vault rules are safe on Stellar Testnet. Reload to try again.</p>
          <pre>{this.state.error.message || String(this.state.error)}</pre>
          <button type="button" className="btn pri sm" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
