import { useState, useEffect, useCallback } from "react";
import type { Popcast } from "@popcaster/shared";
import { PopcastViewer } from "../components/PopcastViewer";
import { DeleteButton } from "../components/DeleteButton";

export function HomePage() {
  const [popcasts, setPopcasts] = useState<Popcast[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarMsg, setSidebarMsg] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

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
        <h1>Popcaster</h1>
        <a href="/create" className="btn btn-primary">New Popcast</a>
      </header>

      <main className="app-main">
        {/* Sidebar: popcast list */}
        <aside className="sidebar">
          <h2>Library</h2>
          <div className="sidebar-search">
            <input
              type="text"
              placeholder="Search popcasts…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search library"
            />
          </div>
          {loading ? (
            <p>Loading...</p>
          ) : popcasts.length === 0 ? (
            <p>No popcasts yet. Create one!</p>
          ) : filteredPopcasts.length === 0 ? (
            <p>No popcasts match "{searchQuery}".</p>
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
                      {p.bubbles.length} bubbles · {p.speakers.length} speakers
                    </span>
                  </button>
                  <DeleteButton
                    label={`Delete ${p.title}`}
                    onDelete={() => handleDelete(p.id)}
                    onError={(msg) => setSidebarMsg(`Couldn't delete "${p.title}": ${msg}`)}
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
              </div>
              <PopcastViewer key={selected.id} popcast={selected} />
            </>
          ) : (
            <div className="empty-state">
              <p>Select a popcast or create a new one.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
