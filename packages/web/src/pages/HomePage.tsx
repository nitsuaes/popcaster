import { useState, useEffect, useCallback, useRef } from "react";
import type { Popcast } from "@popcaster/shared";
import { PopcastViewer } from "../components/PopcastViewer";
import { DeleteButton } from "../components/DeleteButton";
import { MetadataEditor } from "../components/MetadataEditor";
import { LanguageSwitcher, useT } from "../i18n";

export function HomePage() {
  const t = useT();
  const [popcasts, setPopcasts] = useState<Popcast[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarMsg, setSidebarMsg] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // `l` jumps to the library search, unless the user is already typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() !== "l") return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    fetch("/api/popcasts")
      .then((r) => r.json())
      .then(async (data: Popcast[]) => {
        // In dev/prototype mode, show the sample popcast when the API is reachable but empty.
        if (data.length === 0 && import.meta.env.DEV) {
          const mock = await import("../mock/popcasts");
          setPopcasts([mock.default]);
        } else {
          setPopcasts(data);
        }
        setLoading(false);
      })
      .catch(() => {
        // Fallback to mock data if API unavailable
        import("../mock/popcasts").then((m) => {
          setPopcasts([m.default]);
          setLoading(false);
        });
      });
  }, []);

  const handleDelete = useCallback(async (id: string) => {
    const res = await fetch(`/api/popcasts/${id}`, { method: "DELETE" });
    // 404 = already gone server-side (e.g. the dev mock); drop it locally either way
    if (!res.ok && res.status !== 404) {
      throw new Error(`server responded ${res.status}`);
    }
    // Per-popcast viewer state (sort, filters, popped bubbles) is now orphaned
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("popcaster:") && key.endsWith(`:${id}`)) {
        localStorage.removeItem(key);
      }
    }
    setSidebarMsg("");
    setEditing(false);
    setPopcasts((prev) => prev.filter((p) => p.id !== id));
    setSelectedId((sel) => (sel === id ? null : sel));
  }, []);

  const selected = popcasts.find((p) => p.id === selectedId) ?? popcasts[0] ?? null;

  // Filter popcasts by search query (case-insensitive title match)
  const filteredPopcasts = popcasts.filter((p) =>
    p.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="app">
      <header className="app-header">
        <h1>{t("app.name")}</h1>
        <div className="toolbar-spacer" />
        <LanguageSwitcher />
        <a href="/create" className="btn btn-primary">{t("nav.newPopcast")}</a>
      </header>

      <main className="app-main">
        {/* Sidebar: popcast list */}
        <aside className="sidebar">
          <h2>{t("home.library")}</h2>
          <div className="sidebar-search">
            <input
              ref={searchRef}
              type="text"
              placeholder={t("home.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={t("home.searchAria")}
            />
          </div>
          {loading ? (
            <p>{t("common.loading")}</p>
          ) : popcasts.length === 0 ? (
            <p>{t("home.empty")}</p>
          ) : filteredPopcasts.length === 0 ? (
            <p>{t("home.noMatch", { query: searchQuery })}</p>
          ) : (
            <ul className="popcast-list">
              {filteredPopcasts.map((p) => (
                <li key={p.id} className="popcast-row">
                  <button
                    type="button"
                    className={`popcast-item ${p.id === selected?.id ? "active" : ""}`}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <span className="popcast-title">{p.title}</span>
                    <span className="popcast-meta">
                      {t("home.meta", { bubbles: p.bubbles.length, speakers: p.speakers.length })}
                    </span>
                  </button>
                  <DeleteButton
                    label={t("home.deleteLabel", { title: p.title })}
                    onDelete={() => handleDelete(p.id)}
                    onError={(msg) => setSidebarMsg(t("home.deleteError", { title: p.title, msg }))}
                  />
                </li>
              ))}
            </ul>
          )}
          {sidebarMsg && <p className="sidebar-msg">{sidebarMsg}</p>}
        </aside>

        {/* Main content: popcast viewer */}
        <div className="app-content">
          {selected ? (
            <>
              <div className="viewer-header">
                <div>
                  <h2>{selected.title}</h2>
                  {selected.description && (
                    <p className="viewer-desc">{selected.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => setEditing(true)}
                  aria-label={t("home.editAria", { title: selected.title })}
                >
                  {t("common.edit")}
                </button>
              </div>
              <PopcastViewer key={selected.id} popcast={selected} />

              {editing && (
                <MetadataEditor
                  popcast={selected}
                  onClose={() => setEditing(false)}
                  onSaved={(updated) => {
                    setPopcasts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                    setEditing(false);
                  }}
                />
              )}
            </>
          ) : (
            <div className="empty-state">
              <p>{t("home.selectPrompt")}</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
