import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import type { Popcast } from "@popcaster/shared";
import { PopcastViewer } from "../components/PopcastViewer";

export function PopcastPage() {
  const { id } = useParams<{ id: string }>();
  const [popcast, setPopcast] = useState<Popcast | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    fetch(`/api/popcasts/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("not found");
        return r.json();
      })
      .then((data: Popcast) => {
        setPopcast(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="empty-state">Loading...</div>;
  if (!popcast) return <div className="empty-state">Popcast not found.</div>;

  return (
    <div className="app">
      <header className="app-header">
        <a href="/" className="btn btn-secondary">← Back</a>
        <h1>{popcast.title}</h1>
      </header>

      <main className="app-main">
        <div className="app-content">
          <div className="viewer-header">
            <div>
              <h2>{popcast.title}</h2>
              {popcast.description && <p className="viewer-desc">{popcast.description}</p>}
            </div>
          </div>
          <PopcastViewer key={popcast.id} popcast={popcast} />
        </div>
      </main>
    </div>
  );
}
