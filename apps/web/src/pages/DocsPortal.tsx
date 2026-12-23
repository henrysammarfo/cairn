import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CairnLogo } from "../components/Logo";
import { Icon } from "../components/Icons";
import { SlideDrawer } from "../components/SlideDrawer";
import { ArchitectureDiagram } from "../components/ArchitectureDiagram";
import { DOC_PAGES, DOC_TABS, findDocPage, type DocBlock, type DocPage } from "../data/docsContent";
import { api, type Theme } from "../lib/api";

function CopyCodeBlock({ lang, title, code }: { lang: string; title?: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="doc-code-wrap">
      <div className="doc-code-head">
        <span className="mono">{title || lang}</span>
        <button type="button" className="doc-copy-btn" onClick={handleCopy}>
          <Icon name={copied ? "check" : "copy"} size={13} />
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="doc-code-pre mono"><code>{code}</code></pre>
    </div>
  );
}

function LiveHealthWidget() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const runCheck = async () => {
    setLoading(true);
    setErr(null);
    try {
      const data = await api.health();
      setResult(JSON.stringify(data, null, 2));
    } catch (e: any) {
      setErr(e?.message || "Health check failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="doc-widget">
      <div className="doc-widget-head">
        <div>
          <span className="mono pill accent">GET</span>{" "}
          <code className="mono">/api/health</code>
        </div>
        <button type="button" className="btn pri xs" onClick={runCheck} disabled={loading}>
          <Icon name="play" size={12} />
          <span>{loading ? "Checking…" : "Try health check"}</span>
        </button>
      </div>
      {result && <pre className="doc-code-pre mono"><code>{result}</code></pre>}
      {err && <div className="doc-widget-err">{err}</div>}
    </div>
  );
}

function renderBlock(block: DocBlock, idx: number) {
  switch (block.type) {
    case "p":
      return <p key={idx} className="doc-p">{block.text}</p>;
    case "h2":
      return <h2 key={idx} id={block.id} className="doc-h2">{block.text}</h2>;
    case "callout": {
      const iconName =
        block.variant === "warning" ? "alertTriangle" : block.variant === "tip" ? "zap" : "info";
      return (
        <div key={idx} className={`doc-callout is-${block.variant}`}>
          <Icon name={iconName} size={17} className="doc-callout-ic" />
          <div>
            <strong>{block.title}</strong>
            <p>{block.body}</p>
          </div>
        </div>
      );
    }
    case "steps":
      return (
        <div key={idx} className="doc-steps">
          {block.items.map((st, sIdx) => (
            <div key={st.title} className="doc-step">
              <div className="doc-step-num mono">{sIdx + 1}</div>
              <div className="doc-step-body">
                <h3>{st.title}</h3>
                <p>{st.body}</p>
                {st.code && <CopyCodeBlock lang="bash" code={st.code} />}
              </div>
            </div>
          ))}
        </div>
      );
    case "cards":
      return (
        <div key={idx} className="doc-card-grid">
          {block.items.map((c) => (
            <Link key={c.to} to={c.to} className="doc-nav-card">
              <div className="doc-nav-card-head">
                <strong>{c.title}</strong>
                <Icon name="arrowRight" size={14} />
              </div>
              <p>{c.description}</p>
            </Link>
          ))}
        </div>
      );
    case "code":
      return <CopyCodeBlock key={idx} lang={block.lang} title={block.title} code={block.code} />;
    case "table":
      return (
        <div key={idx} className="table-scroll" style={{ margin: "18px 0" }}>
          <table className="data-table">
            <thead>
              <tr>
                {block.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.cells.map((cell, cIdx) => (
                    <td key={cIdx} className={cIdx === 0 ? "mono" : ""}>
                      {cell}
                    </td>
                  ))}
                  {row.link && (
                    <td>
                      <a href={row.link.href} target="_blank" rel="noreferrer" className="link-inline">
                        {row.link.label}
                      </a>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "healthWidget":
      return <LiveHealthWidget key={idx} />;
    default:
      return null;
  }
}

export function DocsPortal({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const params = useParams();
  const navigate = useNavigate();
  const rawSlug = params["*"] || "index";
  const page: DocPage = findDocPage(rawSlug) || DOC_PAGES[0]!;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tabPages = useMemo(
    () => DOC_PAGES.filter((p) => p.tab === page.tab),
    [page.tab]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, DocPage[]>();
    for (const p of tabPages) {
      const list = map.get(p.group) || [];
      list.push(p);
      map.set(p.group, list);
    }
    return Array.from(map.entries());
  }, [tabPages]);

  const toc = useMemo(
    () =>
      page.blocks
        .filter((b): b is Extract<DocBlock, { type: "h2" }> => b.type === "h2")
        .map((b) => ({ id: b.id, text: b.text })),
    [page]
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_PAGES.slice(0, 6);
    return DOC_PAGES.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q)
    );
  }, [query]);

  const pageIdx = DOC_PAGES.findIndex((p) => p.slug === page.slug);
  const prevPage = pageIdx > 0 ? DOC_PAGES[pageIdx - 1] : null;
  const nextPage = pageIdx >= 0 && pageIdx < DOC_PAGES.length - 1 ? DOC_PAGES[pageIdx + 1] : null;

  const showSystemDiagram =
    page.slug === "index" || page.slug === "concepts/partial-liens" || page.slug === "concepts/fleet-upgrades";
  const showRevocationDiagram =
    page.slug === "concepts/delegates-and-epochs" || page.slug === "security/threat-model";

  const sidebarNav = (
    <nav className="docs-side-nav" aria-label="Documentation sections">
      {grouped.map(([groupName, pages]) => (
        <div key={groupName} className="docs-side-group">
          <div className="docs-side-group-title">{groupName}</div>
          {pages.map((p) => {
            const to = p.slug === "index" ? "/docs" : `/docs/${p.slug}`;
            const isActive = p.slug === page.slug;
            return (
              <Link
                key={p.slug}
                to={to}
                className={`docs-side-link ${isActive ? "is-active" : ""}`}
                onClick={() => setDrawerOpen(false)}
              >
                {p.title}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="docs-shell">
      <header className="docs-topbar">
        <div className="docs-topbar-in">
          <div className="docs-topbar-left">
            <button
              type="button"
              className="icon-btn docs-mobile-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open documentation navigation"
            >
              <Icon name="menu" size={18} />
            </button>
            <Link to="/" className="brand">
              <CairnLogo size={22} />
              <span>Cairn</span>
            </Link>
            <span className="docs-badge">Docs</span>
          </div>

          <div className="docs-topbar-tabs">
            {DOC_TABS.map((t) => {
              const first = DOC_PAGES.find((p) => p.tab === t.id);
              const target = first ? (first.slug === "index" ? "/docs" : `/docs/${first.slug}`) : "/docs";
              return (
                <Link
                  key={t.id}
                  to={target}
                  className={`docs-tab-link ${page.tab === t.id ? "is-active" : ""}`}
                >
                  {t.label}
                </Link>
              );
            })}
          </div>

          <div className="docs-topbar-right">
            <button
              type="button"
              className="docs-search-btn"
              onClick={() => setSearchOpen(true)}
            >
              <Icon name="search" size={14} />
              <span>Search docs</span>
              <kbd className="mono">⌘K</kbd>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
            </button>
            <Link to="/app" className="btn pri xs">
              Open app
            </Link>
          </div>
        </div>
      </header>

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        side="left"
        title="Documentation"
      >
        <div className="docs-drawer-tabs">
          {DOC_TABS.map((t) => {
            const first = DOC_PAGES.find((p) => p.tab === t.id);
            const target = first ? (first.slug === "index" ? "/docs" : `/docs/${first.slug}`) : "/docs";
            return (
              <Link
                key={t.id}
                to={target}
                className={`pill ${page.tab === t.id ? "accent" : ""}`}
                onClick={() => setDrawerOpen(false)}
              >
                {t.label}
              </Link>
            );
          })}
        </div>
        {sidebarNav}
      </SlideDrawer>

      <div className="docs-body">
        <aside className="docs-sidebar">{sidebarNav}</aside>

        <article className="docs-article">
          <div className="docs-kicker">{page.group}</div>
          <h1 className="docs-title">{page.title}</h1>
          <p className="docs-desc">{page.description}</p>

          {showSystemDiagram && (
            <div style={{ margin: "24px 0" }}>
              <ArchitectureDiagram variant="system" mode="technical" />
            </div>
          )}

          {showRevocationDiagram && (
            <div style={{ margin: "24px 0" }}>
              <ArchitectureDiagram variant="revocation" mode="technical" />
            </div>
          )}

          <div className="docs-content">
            {page.blocks.map((block, idx) => renderBlock(block, idx))}
          </div>

          <div className="docs-pager">
            {prevPage ? (
              <Link
                to={prevPage.slug === "index" ? "/docs" : `/docs/${prevPage.slug}`}
                className="docs-pager-card"
              >
                <span className="docs-pager-label">Previous</span>
                <strong>{prevPage.title}</strong>
              </Link>
            ) : (
              <div />
            )}
            {nextPage ? (
              <Link
                to={nextPage.slug === "index" ? "/docs" : `/docs/${nextPage.slug}`}
                className="docs-pager-card is-next"
              >
                <span className="docs-pager-label">Next</span>
                <strong>{nextPage.title}</strong>
              </Link>
            ) : (
              <div />
            )}
          </div>
        </article>

        <aside className="docs-toc">
          {toc.length > 0 && (
            <>
              <div className="docs-toc-title">On this page</div>
              {toc.map((item) => (
                <a key={item.id} href={`#${item.id}`} className="docs-toc-link">
                  {item.text}
                </a>
              ))}
            </>
          )}
        </aside>
      </div>

      {searchOpen && (
        <div className="modal-root" role="dialog" aria-modal="true" aria-label="Search documentation">
          <div className="modal-backdrop" onClick={() => setSearchOpen(false)} />
          <div className="modal-card">
            <div className="docs-search-input-row">
              <Icon name="search" size={16} />
              <input
                type="text"
                autoFocus
                placeholder="Search documentation…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button type="button" className="icon-btn" onClick={() => setSearchOpen(false)} aria-label="Close">
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="docs-search-list">
              {searchResults.map((r) => (
                <button
                  key={r.slug}
                  type="button"
                  className="docs-search-hit"
                  onClick={() => {
                    setSearchOpen(false);
                    setQuery("");
                    navigate(r.slug === "index" ? "/docs" : `/docs/${r.slug}`);
                  }}
                >
                  <div>
                    <strong>{r.title}</strong>
                    <span>{r.description}</span>
                  </div>
                  <span className="pill">{r.group}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
