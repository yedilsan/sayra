import { useCallback, useEffect, useState } from 'react';
import { SessionExpiredError } from '../api/client';
import { errorText } from './errors';

/** Loads data for a page and lets the page reload it after a save. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await load());
      setError(null);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setError(errorText(err));
      }
    } finally {
      setLoading(false);
    }
    // load is expected to be stable (a module-level function or useCallback).
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload };
}
