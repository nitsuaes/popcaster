import type { Popcast } from "@popcaster/shared";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { DeleteButton } from "../components/DeleteButton";
import { MetadataEditor } from "../components/MetadataEditor";
import { PopcastViewer } from "../components/PopcastViewer";
import { LanguageSwitcher, useT } from "../i18n";

export function PopcastPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const [popcast, setPopcast] = useState<Popcast | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteError, setDeleteError] = useState("");
  const [editing, setEditing] = useState(false);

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

  if (loading) return <div className="empty-state">{t("common.loading")}</div>;
  if (!popcast) return <div className="empty-state">{t("popcast.notFound")}</div>;

  return (
    <div className="app">
      <header className="app-header">
        <a href="/" className="btn btn-secondary">
          {t("nav.back")}
        </a>
        <h1>{popcast.title}</h1>
        <div className="toolbar-spacer" />
        {deleteError && <span className="sidebar-msg">{deleteError}</span>}
        <LanguageSwitcher />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setEditing(true)}
          aria-label={t("popcast.editAria")}
        >
          {t("common.edit")}
        </button>
        <DeleteButton
          label={t("popcast.deleteLabel")}
          onDelete={async () => {
            const res = await fetch(`/api/popcasts/${popcast.id}`, { method: "DELETE" });
            if (!res.ok && res.status !== 404) throw new Error(`server responded ${res.status}`);
            window.location.href = "/";
          }}
          onError={(msg) => setDeleteError(t("popcast.deleteError", { msg }))}
        />
      </header>

      {editing && (
        <MetadataEditor
          popcast={popcast}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            setPopcast(updated);
            setEditing(false);
          }}
        />
      )}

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
