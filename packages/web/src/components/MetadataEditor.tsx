import { speakerColor } from "@popcaster/shared";
import type { Popcast, Speaker } from "@popcaster/shared";
import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

interface Props {
  popcast: Popcast;
  onClose: () => void;
  onSaved: (updated: Popcast) => void;
}

const TITLE_MAX = 200;
const DESCRIPTION_MAX = 1000;
const NAME_MAX = 60;

/** Modal for renaming a popcast, editing its description, and renaming/recoloring speakers. */
export function MetadataEditor({ popcast, onClose, onSaved }: Props) {
  const t = useT();
  const [title, setTitle] = useState(popcast.title);
  const [description, setDescription] = useState(popcast.description ?? "");
  const [speakers, setSpeakers] = useState<Speaker[]>(() =>
    popcast.speakers.map((s) => ({ ...s, color: s.color ?? speakerColor(s.name) })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  const dirty =
    title.trim() !== popcast.title ||
    description.trim() !== (popcast.description ?? "") ||
    speakers.some((s, i) => s.name !== popcast.speakers[i]?.name || s.color !== popcast.speakers[i]?.color);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      // Keep tab focus inside the dialog.
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, input, textarea, select, [href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/popcasts/${popcast.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          speakers: speakers.map((s) => ({ id: s.id, name: s.name.trim(), color: s.color })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `server responded ${res.status}`);
      }
      onSaved((await res.json()) as Popcast);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("metadata.couldNotSave"));
      setSaving(false);
    }
  }

  // No click-outside-to-close: a stray click shouldn't throw away half-finished edits.
  // Escape and Cancel both close it, and Escape is handled above.
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="metadata-heading" ref={dialogRef}>
        <h2 id="metadata-heading" className="modal-title">
          {t("metadata.heading")}
        </h2>

        <form onSubmit={handleSubmit} className="modal-body">
          <label className="field">
            <span className="field-label">{t("metadata.titleLabel")}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={TITLE_MAX}
              required
              autoFocus
            />
          </label>

          <label className="field">
            <span className="field-label">{t("metadata.descLabel")}</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={DESCRIPTION_MAX}
              rows={3}
              placeholder={t("metadata.descPlaceholder")}
            />
          </label>

          <fieldset className="field">
            <legend className="field-label">{t("metadata.speakersLegend")}</legend>
            <p className="field-hint">{t("metadata.speakersHint")}</p>
            {speakers.map((s, i) => (
              <div key={s.id} className="speaker-edit-row">
                <input
                  type="color"
                  className="color-input"
                  value={s.color ?? speakerColor(s.name)}
                  onChange={(e) =>
                    setSpeakers((prev) => prev.map((p, j) => (j === i ? { ...p, color: e.target.value } : p)))
                  }
                  aria-label={t("metadata.colorAria", { name: s.name })}
                />
                <input
                  type="text"
                  className="speaker-name-input"
                  value={s.name}
                  onChange={(e) =>
                    setSpeakers((prev) => prev.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)))
                  }
                  maxLength={NAME_MAX}
                  aria-label={t("metadata.nameAria", { index: i + 1 })}
                />
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    setSpeakers((prev) =>
                      prev.map((p, j) => (j === i ? { ...p, color: speakerColor(p.name || s.name) } : p)),
                    )
                  }
                  title={t("metadata.autoTitle")}
                >
                  {t("metadata.auto")}
                </button>
              </div>
            ))}
          </fieldset>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              {t("common.cancel")}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !dirty || !title.trim()}>
              {saving ? t("metadata.saving") : t("metadata.saveChanges")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
