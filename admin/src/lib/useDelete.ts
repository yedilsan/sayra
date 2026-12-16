import { useState } from 'react';
import { errorText } from './errors';

/** State for the "Delete?" dialog: what is being deleted, and what went wrong. */
export function useDelete(onDeleted: () => void | Promise<void>) {
  const [target, setTarget] = useState<{
    id: string;
    remove: () => Promise<unknown>;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return {
    open: target !== null,
    busy,
    error,
    ask: (id: string, remove: () => Promise<unknown>) => {
      setError(null);
      setTarget({ id, remove });
    },
    cancel: () => {
      setTarget(null);
      setError(null);
    },
    confirm: async () => {
      if (!target) {
        return;
      }
      setBusy(true);
      try {
        await target.remove();
        setTarget(null);
        await onDeleted();
      } catch (err) {
        setError(errorText(err));
      } finally {
        setBusy(false);
      }
    },
  };
}
