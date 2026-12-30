import { picturesApart } from './pictures';
import { appFetch } from './transport';

// The automatic backup as the window knows it. The desktop side makes the copies (desktop/backup.ts).
export type BackupCopy = { name: string; day: string; bytes: number };
export type BackupStatus = {
  // Where the copies go; empty while it is off.
  folder: string;
  last?: number;
  // Whether that copy holds everything saved now.
  current: boolean;
  failed?: { at: number; why: string };
  copies: BackupCopy[];
  // Whether this computer has a OneDrive folder to offer.
  oneDrive?: boolean;
};

const dayStart = (time: number) => new Date(time).setHours(0, 0, 0, 0);
// "today", "yesterday", "on Tuesday" within the week, then "on 3 Dec".
export function dayWords(time: number, now = Date.now()) {
  const days = Math.round((dayStart(now) - dayStart(time)) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return (
    'on ' +
    new Date(time).toLocaleDateString(
      undefined,
      days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' },
    )
  );
}
// A copy's day, from the date in its name.
export const copyDay = (day: string) =>
  new Date(day + 'T12:00:00').toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
// The last two folders of a path, which is as much as anybody needs to know which one it is.
export const folderWords = (folder: string) =>
  folder
    .split(/[\\/]+/)
    .filter(Boolean)
    .slice(-2)
    .join(' › ');

// An automatic copy keeps its pictures beside it. One opened from a file gets them back here, and `missing` is how many
// couldn't be found.
export async function wholeBackup(file: File): Promise<{ document: unknown; missing: number }> {
  const document: unknown = JSON.parse(await file.text());
  if (!picturesApart(document).length) return { document, missing: 0 };
  const r = await appFetch('/api/backup/fill', {
      method: 'POST',
      body: JSON.stringify({ document, file: window.waypoint?.pathOf?.(file) }),
    }),
    whole = (await r.json()) as { document: unknown; missing: number; error?: string };
  if (!r.ok) throw new Error(whole.error || 'That copy could not be opened.');
  return whole;
}
export const missingWords = (missing: number) =>
  missing
    ? ` ${missing === 1 ? 'One picture was' : missing + ' pictures were'} missing: keep the Pictures folder with the copies.`
    : '';
