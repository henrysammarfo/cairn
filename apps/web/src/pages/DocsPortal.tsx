import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CairnLogo } from "../components/Logo";
import { Icon } from "../components/Icons";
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
        <div key={idx} className="table-wrap doc-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                {block.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {r.cells.map((c, cIdx) => (
                    <td key={cIdx} className={cIdx === 0 ? "mono" : undefined}>{c}</td>
                  ))}
                  {r.link && (
                    <td>
                      <a href={r.link.href} target="_blank" rel="noreferrer" className="link sm-link">
                        {r.link.label} <Icon name="arrowUpRight" size={13} />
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
  const page: DocPage = useMemo(() => findDocPage(rawSlug), [rawSlug]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeHeading, setActiveHeading] = useState<string>("");

  const headings = useMemo(
    () =>
      page.blocks
        .filter((b): b is Extract<DocBlock, { type: "h2" }> => b.type === "h2")
        .map((b) => ({ id: b.id, text: b.text })),
    [page]
  );

  useEffect(() => {
    setActiveHeading(headings[0]?.id || "");
    window.scrollTo({ top: 0 });
  }, [page.slug, headings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const tabPages = useMemo(
    () => DOC_PAGES.filter((p) => p.tab === page.tab),
    [page.tab]
  );

  const groupedPages = useMemo(() => {
    const map = new Map<string, DocPage[]>();
    for (const p of tabPages) {
      const arr = map.get(p.group) || [];
      arr.push(p);
      map.set(p.group, arr);
    }
    return Array.from(map.entries());
  }, [tabPages]);

  const pageIdx = DOC_PAGES.findIndex((p) => p.slug === page.slug);
  const prevPage = pageIdx > 0 ? DOC_PAGES[pageIdx - 1] : null;
  const nextPage = pageIdx >= 0 && pageIdx < DOC_PAGES.length - 1 ? DOC_PAGES[pageIdx + 1] : null;

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_PAGES.slice(0, 7);
    return DOC_PAGES.filter((p) => {
      if (p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)) return true;
      return p.blocks.some((b) => {
        if ("text" in b && b.text.toLowerCase().includes(q)) return true;
        if ("body" in b && b.body.toLowerCase().includes(q)) return true;
        if ("code" in b && b.code.toLowerCase().includes(q)) return true;
        return false;
      });
    });
  }, [query]);

  const pagePath = (slug: string) => (slug === "index" ? "/docs" : `/docs/${slug}`);

  return (
    <div className="docs-shell">
      <header className="docs-topbar">
        <div className="docs-topbar-in">
          <div className="docs-topbar-left">
            <button
              type="button"
              className="icon-btn docs-mobile-btn"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle docs navigation"
            >
              <Icon name={mobileNavOpen ? "x" : "menu"} size={18} />
            </button>
            <Link to="/" className="brand">
              <CairnLogo size={22} />
              <span>Cairn</span>
            </Link>
            <span className="pill">Docs</span>
          </div>

          <button
            type="button"
            className="docs-search-trigger"
            onClick={() => setSearchOpen(true)}
            aria-label="Search documentation"
          >
            <Icon name="search" size={15} />
            <span>Search docs…</span>
            <kbd className="mono">⌘K</kbd>
          </button>

          <div className="docs-topbar-right">
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            </button>
            <Link to="/app" className="btn pri sm">
              Open app
            </Link>
          </div>
        </div>

        <div className="docs-tabs-bar">
          <div className="docs-tabs-in">
            {DOC_TABS.map((t) => (
              <Link
                key={t.id}
                to={pagePath(t.defaultSlug)}
                className={`docs-tab ${page.tab === t.id ? "is-active" : ""}`}
              >
                {t.label}
              </Link>
            ))}
          </div>
        </div>
      </header>

      <div className="docs-layout">
        <aside className={`docs-sidebar ${mobileNavOpen ? "is-open" : ""}`}>
          {groupedPages.map(([groupName, pages]) => (
            <div key={groupName} className="docs-group">
              <div className="docs-group-title">{groupName}</div>
              {pages.map((p) => (
                <Link
                  key={p.slug}
                  to={pagePath(p.slug)}
                  className={`docs-side-link ${p.slug === page.slug ? "is-active" : ""}`}
                  onClick={() => setMobileNavOpen(false)}
                >
                  {p.title}
                </Link>
              ))}
            </div>
          ))}
        </aside>

        <main className="docs-main fade-in" key={page.slug}>
          <div className="docs-breadcrumb">
            <span>{page.group}</span>
            <Icon name="chevronRight" size={14} />
            <span>{page.title}</span>
          </div>

          <h1 className="docs-h1">{page.title}</h1>
          <p className="docs-lead">{page.description}</p>

          <div className="docs-content">
            {page.blocks.map((block, idx) => renderBlock(block, idx))}
          </div>

          <div className="docs-pager">
            {prevPage ? (
              <Link to={pagePath(prevPage.slug)} className="docs-pager-card">
                <span className="muted"><Icon name="chevronLeft" size={14} /> Previous</span>
                <strong>{prevPage.title}</strong>
              </Link>
            ) : <div />}
            {nextPage ? (
              <Link to={pagePath(nextPage.slug)} className="docs-pager-card is-next">
                <span className="muted">Next <Icon name="chevronRight" size={14} /></span>
                <strong>{nextPage.title}</strong>
              </Link>
            ) : <div />}
          </div>
        </main>

        <aside className="docs-toc">
          <div className="docs-toc-in">
            <div className="docs-toc-title">On this page</div>
            {headings.length === 0 ? (
              <span className="muted" style={{ fontSize: 13 }}>Overview</span>
            ) : (
              headings.map((h) => (
                <a
                  key={h.id}
                  href={`#${h.id}`}
                  className={`docs-toc-link ${activeHeading === h.id ? "is-active" : ""}`}
                  onClick={() => setActiveHeading(h.id)}
                >
                  {h.text}
                </a>
              ))
            )}
          </div>
        </aside>
      </div>

      {searchOpen && (
        <div className="modal-backdrop" onClick={() => setSearchOpen(false)}>
          <div className="search-modal fade-in" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Search docs">
            <div className="search-input-row">
              <Icon name="search" size={17} />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guides, security, contracts, API…"
                className="search-input"
              />
              <button type="button" className="icon-btn" onClick={() => setSearchOpen(false)} aria-label="Close search">
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="search-results">
              {searchResults.length === 0 ? (
                <div className="search-empty">No matching documentation pages.</div>
              ) : (
                searchResults.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    className="search-result-row"
                    onClick={() => {
                      setSearchOpen(false);
                      setQuery("");
                      navigate(pagePath(item.slug));
                    }}
                  >
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.description}</p>
                    </div>
                    <span className="pill">{item.group}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
