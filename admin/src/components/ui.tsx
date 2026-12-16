import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
}) {
  // Hint and error sit outside the <label>, so the field's name stays short.
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label className="field">
        {label}
        {children}
      </label>
      {hint && !error ? <span className="field-hint">{hint}</span> : null}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function Banner({
  kind,
  children,
}: {
  kind: 'warn' | 'error' | 'info';
  children: ReactNode;
}) {
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Toast({
  message,
  onDone,
}: {
  message: string | null;
  onDone: () => void;
}) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!message) {
      return;
    }
    const timer = setTimeout(() => done.current(), 2500);
    return () => clearTimeout(timer);
  }, [message]);

  if (!message) {
    return null;
  }
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}

export function Dialog({
  title,
  children,
  actions,
  onClose,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
}) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="card dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        {children}
        <div className="actions">{actions}</div>
      </div>
    </div>
  );
}

/** Asks before a delete; shows the server's reason if the delete is refused. */
export function ConfirmDelete({
  what,
  detail,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  what: string;
  detail?: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (error) {
    return (
      <Dialog
        title="Нельзя удалить"
        onClose={onCancel}
        actions={
          <button className="btn" type="button" onClick={onCancel}>
            Понятно
          </button>
        }
      >
        <p>{error}</p>
      </Dialog>
    );
  }
  return (
    <Dialog
      title={`Удалить ${what}?`}
      onClose={onCancel}
      actions={
        <>
          <button className="btn secondary" type="button" onClick={onCancel}>
            Отмена
          </button>
          <span className="spacer" />
          <button
            className="btn danger solid"
            type="button"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Удаляю…' : 'Удалить'}
          </button>
        </>
      }
    >
      <p>{detail ?? 'Это нельзя отменить. Из приложения запись пропадёт сразу.'}</p>
    </Dialog>
  );
}

export function Loading() {
  return <div className="loading">Загружаю…</div>;
}
