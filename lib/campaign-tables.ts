import MarkdownIt from 'markdown-it';
import type { Campaign } from './campaign';
import { memoryOf } from './memory';
import { pageName } from './page-name';
import { markRollTables, type FoundTable } from './roll-tables';

// Finding the rollable tables in a campaign's text. It parses Markdown, so it lives apart from lib/roll-tables: the
// screens that only roll a table then leave the parser out of the main bundle.
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: false });
export const tablesInText = (text: string) => markRollTables(markdown.parse(text, {}));
// Every rollable table in the campaign: wiki pages, session notes and table cards.
export function campaignTables(c: Campaign): FoundTable[] {
  const found: FoundTable[] = [];
  const add = (id: string, source: string, text: string) =>
    tablesInText(text).forEach((t, n) =>
      found.push({ id: id + ':' + n, source, title: t.title || source, table: t.table }),
    );
  for (const p of memoryOf(c).pages) add('page:' + p.id, pageName(p), p.body);
  c.sessions.forEach((s, i) =>
    add('session:' + s.id, 'Session ' + (i + 1) + ' · ' + s.title, s.plan),
  );
  for (const card of c.cards) add('card:' + card.id, 'Card · ' + card.title, card.body);
  return found;
}
