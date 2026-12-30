import { useEffect, useEffectEvent, useState } from 'react';
import { Check, CloudUpload, FolderOpen, RotateCcw } from 'lucide-react';
import {
  copyDay,
  dayWords,
  folderWords,
  missingWords,
  type BackupCopy,
  type BackupStatus,
} from '../lib/backup';
import { count } from '../lib/plural';
import { appFetch } from '../lib/transport';

const clock = (time: number) =>
  new Date(time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const size = (bytes: number) =>
  bytes < 1e6 ? Math.max(1, Math.round(bytes / 1000)) + ' KB' : (bytes / 1e6).toFixed(1) + ' MB';

// The automatic backup: off until the DM picks a folder, then when it last ran, where it goes, and its copies. On the
// opening screen, when the save itself can't be read, only the copies show, to open one in its place.
export default function BackupSettings({
  status,
  onStatus,
  opening = false,
  disabled,
  onRestore,
  onError,
  onNotice,
}: {
  status: BackupStatus | null;
  onStatus: (status: BackupStatus) => void;
  opening?: boolean;
  disabled: boolean;
  onRestore: (data: unknown, label: string, note: string) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const [busy, setBusy] = useState('');
  async function ask<T>(what: string, body?: unknown) {
    setBusy(what);
    try {
      const r = await appFetch('/api/backup' + (what && '/' + what), {
          method: what ? 'POST' : 'GET',
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        reply = (await r.json()) as T & { error?: string };
      if (!r.ok) throw new Error(reply?.error || 'The backup could not be reached.');
      return reply;
    } catch (e) {
      onError(e instanceof Error ? e.message : 'The backup could not be reached.');
    } finally {
      setBusy('');
    }
  }
  async function change(what: 'choose' | 'run' | 'stop', body?: unknown) {
    const now = await ask<BackupStatus>(what, body);
    if (!now) return;
    onStatus(now);
    if (what === 'stop') onNotice('Automatic backup is off. The copies already made stay there.');
    else if (now.folder && !now.failed && now.last)
      onNotice('Backed up to ' + folderWords(now.folder) + '.');
  }
  // It may have run since the window last asked.
  const look = useEffectEvent(async () => {
    const r = await appFetch('/api/backup'),
      now = (await r.json()) as BackupStatus;
    if (r.ok && typeof now?.folder === 'string') onStatus(now);
  });
  useEffect(() => {
    look().catch(() => {});
  }, []);
  async function restore(copy: BackupCopy) {
    const whole = await ask<{ document: unknown; missing: number }>('read', { name: copy.name });
    if (whole) onRestore(whole.document, copyDay(copy.day), missingWords(whole.missing));
  }
  const on = !!status?.folder,
    copies = status?.copies || [];
  if (opening && !copies.length) return null;
  const list = (
    <ul className="restore-list">
      {copies.map((copy) => (
        <li key={copy.name}>
          <div>
            <strong>{copyDay(copy.day)}</strong>
            <span>
              {size(copy.bytes)}
              {/\(\d+\)/.test(copy.name) && ' · from another computer or folder'}
            </span>
          </div>
          <button
            type="button"
            className="button"
            disabled={disabled || !!busy}
            aria-label={
              (opening ? 'Open' : 'Restore copy of') +
              ' the campaigns backed up ' +
              copyDay(copy.day)
            }
            onClick={() => void restore(copy)}
          >
            <RotateCcw size={14} aria-hidden="true" /> {opening ? 'Open' : 'Restore copy'}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="restore-points backup" aria-labelledby="backup-title">
      <h3 id="backup-title">
        <CloudUpload size={16} aria-hidden="true" /> Automatic backup
      </h3>
      {opening ? (
        list
      ) : on ? (
        <>
          {status!.failed ? (
            <p className="error-text" role="alert">
              It hasn’t worked since {dayWords(status!.failed.at).replace(/^on /, '')}.{' '}
              {status!.failed.why}
            </p>
          ) : (
            <p className="backup-last">
              <Check size={16} aria-hidden="true" />
              <span>
                Last backed up {status!.last ? dayWords(status!.last) : 'never'}
                {status!.last && ' at ' + clock(status!.last)}, to{' '}
                <b title={status!.folder}>{folderWords(status!.folder)}</b>.
                {status!.current && ' Nothing has changed since.'}
              </span>
            </p>
          )}
          <p className="tiny muted">
            Copies are made while you work and when you close Waypoint: one for each day for two
            weeks, then one a month for a year. Recordings aren’t in them.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="button"
              disabled={!!busy}
              onClick={() => void change('run')}
            >
              <CloudUpload size={15} aria-hidden="true" /> Back up now
            </button>
            <button
              type="button"
              className="button"
              disabled={!!busy}
              onClick={() => void ask('open')}
            >
              <FolderOpen size={15} aria-hidden="true" /> Show the folder
            </button>
            <button
              type="button"
              className="text-button"
              disabled={!!busy}
              onClick={() => void change('choose', {})}
            >
              Change the folder
            </button>
            <button
              type="button"
              className="text-button"
              disabled={!!busy}
              onClick={() => void change('stop')}
            >
              Stop
            </button>
          </div>
          {copies.length > 0 && (
            <details className="backup-copies">
              <summary>{count(copies.length, 'copy', 'copies')} to go back to</summary>
              {list}
            </details>
          )}
        </>
      ) : (
        <>
          <p>
            Your campaigns are only on this computer. Pick a folder, and Waypoint keeps a dated copy
            of them there by itself. In OneDrive, they’re safe even if this computer isn’t.
          </p>
          <div className="modal-actions">
            {status?.oneDrive && (
              <button
                type="button"
                className="button primary"
                disabled={!!busy}
                onClick={() => void change('choose', { oneDrive: true })}
              >
                <CloudUpload size={16} aria-hidden="true" /> Back up to OneDrive
              </button>
            )}
            <button
              type="button"
              className={'button' + (status?.oneDrive ? '' : ' primary')}
              disabled={!!busy}
              onClick={() => void change('choose', {})}
            >
              <FolderOpen size={16} aria-hidden="true" /> Choose a folder
            </button>
          </div>
        </>
      )}
    </section>
  );
}
