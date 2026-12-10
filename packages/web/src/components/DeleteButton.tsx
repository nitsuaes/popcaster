import { useState } from "react";
import { useT } from "../i18n";

interface Props {
  /** Performs the deletion. Throw (or reject) to report a failure. */
  onDelete: () => Promise<void>;
  /** Notified with a message if onDelete throws. */
  onError?: (message: string) => void;
  /** Accessible name for the initial trash button. */
  label?: string;
}

/**
 * Two-step delete control: 🗑 → "Delete" / cancel.
 * Avoids accidental removals without a modal dialog.
 */
export function DeleteButton({ onDelete, onError, label }: Props) {
  const t = useT();
  const resolvedLabel = label ?? t("common.delete");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onDelete();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : String(err));
      setBusy(false);
      setConfirming(false);
    }
    // On success the caller usually unmounts us (list update / navigation),
    // so state resets there are intentionally skipped.
  }

  if (!confirming) {
    return (
      <button
        type="button"
        className="delete-btn"
        aria-label={resolvedLabel}
        title={resolvedLabel}
        onClick={() => setConfirming(true)}
      >
        🗑
      </button>
    );
  }

  return (
    <span className="delete-confirm" role="group" aria-label={t("delete.confirmAria")}>
      <button
        type="button"
        className="btn btn-small btn-danger"
        onClick={confirm}
        disabled={busy}
        autoFocus
      >
        {busy ? "…" : t("common.delete")}
      </button>
      <button
        type="button"
        className="btn btn-small"
        onClick={() => setConfirming(false)}
        disabled={busy}
        aria-label={t("delete.cancelAria")}
      >
        ✗
      </button>
    </span>
  );
}
