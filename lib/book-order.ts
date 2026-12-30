import type { Campaign } from './campaign';
import { memoryOf, type WikiPage } from './memory';
import { sessionNumber } from './playbook';

// The wiki in the campaign's own order, with the forms there are to print ("Toll Tracker (paper copy)") after the pages
// there are to read.
const isForm = (title: string) => /\((?:paper copy|printable|blank form)\)\s*$/i.test(title);
export const bookOrder = (pages: readonly WikiPage[]) => [
  ...pages.filter((p) => !isForm(p.title)),
  ...pages.filter((p) => isForm(p.title)),
];
// Where to start reading when nothing is chosen: the book's own chapter for the session, or else its first page with
// anything on it.
export function startPage(c: Campaign, sessionId: string) {
  const pages = bookOrder(memoryOf(c).pages).filter((p) => p.body.trim()),
    at = c.sessions.findIndex((s) => s.id === sessionId),
    chapter =
      at < 0 ? '' : 'session ' + sessionNumber(c.sessions[at].title, at).toLowerCase() + ':';
  return (chapter && pages.find((p) => p.title.toLowerCase().startsWith(chapter))) || pages[0];
}
