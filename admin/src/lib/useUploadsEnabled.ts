import { useEffect, useState } from 'react';
import { uploadsApi } from '../api/endpoints';

let cached: Promise<boolean> | null = null;

/** Asks the server once whether Cloudinary is set up. null while unknown. */
export function useUploadsEnabled() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    cached ??= uploadsApi
      .status()
      .then((status) => status.enabled)
      .catch(() => {
        cached = null;
        return false;
      });
    void cached.then((value) => {
      if (alive) {
        setEnabled(value);
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  return enabled;
}
