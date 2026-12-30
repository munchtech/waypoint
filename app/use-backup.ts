import { useCallback, useEffect, useState } from 'react';
import type { BackupStatus } from '../lib/backup';
import { appFetch } from '../lib/transport';

// How the automatic backup stands. It runs by itself on the desktop side, so the window asks again whenever the DM comes
// back to it.
export function useBackup() {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const refresh = useCallback(async () => {
    try {
      const r = await appFetch('/api/backup'),
        now = (await r.json()) as BackupStatus;
      if (r.ok && typeof now?.folder === 'string') setStatus(now);
    } catch {
      // What was last known stays on show.
    }
  }, []);
  useEffect(() => {
    const again = () => void refresh();
    again();
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [refresh]);
  return { status, setStatus, refresh };
}
