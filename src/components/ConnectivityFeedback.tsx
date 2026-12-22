import type { ReactNode } from "react";

export function Feedback({ error, notice, busy, retry }: {
  error?: string; notice?: string; busy?: string; retry?: () => void;
}) {
  return <div className="connect-feedback">
    {error && <p className="connect-message is-error" role="alert">{error}
      {retry && <button type="button" onClick={retry}>Try again</button>}</p>}
    {(busy || notice) && <p className={`connect-message ${busy ? "is-pending" : "is-success"}`} role="status">{busy || notice}</p>}
  </div>;
}

export function ConfirmAction({ children, confirm, cancel, onConfirm, onCancel, busy = false }: {
  children: ReactNode; confirm: string; cancel: string;
  onConfirm: () => void; onCancel: () => void; busy?: boolean;
}) {
  return <div className="connect-confirm" role="group" aria-label="Confirm action">
    <p>{children}</p><div className="connect-actions">
      <button type="button" disabled={busy} onClick={onConfirm}>{confirm}</button>
      <button type="button" disabled={busy} onClick={onCancel}>{cancel}</button>
    </div>
  </div>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="connect-empty">{children}</p>;
}
