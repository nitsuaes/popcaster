import { useState, useEffect } from "react";
import type { Popcast } from "@popcaster/shared";
import { PopcastViewer } from "../components/PopcastViewer";

export function HomePage() {
  const [popcasts, setPopcasts] = useState<Popcast[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

  const selected = popcasts.find((p) => p.id === selectedId) ?? popcasts[0] ?? null;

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
          {loading ? (
            <p>Loading...</p>
          ) : popcasts.length === 0 ? (
            <p>No popcasts yet. Create one!</p>
          ) : (
            <ul className="popcast-list">
              {popcasts.map((p) => (
                <li key={p.id}>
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
                </li>
              ))}
            </ul>
          )}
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
