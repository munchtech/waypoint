import type { Branch, Campaign, Session } from './campaign';
import { searchCampaign, type SearchHit } from './campaign-search';
import { memoryOf } from './memory';
import { isPossible, sessionTag } from './playbook';
import { answerLine, isQuestion, openingLine, searchWords, wordFit } from './word-match';

// The search made while the game runs: one list of the cards, pages, people and fights that answer what was typed,
// tonight's first. A card for another night, or one that can't happen now, is still found, further down.
export type TableHit = SearchHit & {
  play?: Branch;
  // What it is, in two or three words: "This scene", "Tonight", "Anytime", "Your party", "NPC".
  label: string;
  // The line that answers what was typed, for a page; what to do, for a card.
  line: string;
};
export function tableSearch(
  c: Campaign,
  session: Session,
  query: string,
  scene = '',
  max = 8,
): TableHit[] {
  if (query.trim().length < 2) return [];
  const m = memoryOf(c),
    pb = m.playbook,
    typed = searchWords(query),
    asked = isQuestion(query),
    // Every word typed is in its name, near enough: "ila" for Ila Harrow, "mother salow" for Mother Sallow.
    called = (e: { title: string; aliases?: string }) => {
      const names = searchWords(e.title + ' ' + (e.aliases || ''));
      return typed.every((t) => names.some((w) => wordFit(w, t) >= 0.5));
    },
    plays = new Map<string, Branch>();
  for (const s of c.sessions) for (const p of s.branches) plays.set(p.id, p);
  for (const p of pb?.anytime || []) plays.set(p.id, p);
  const own = new Set(c.cards.filter((k) => !/campaign guide$/i.test(k.source)).map((k) => k.id)),
    inScene = (p?: Branch) => !!scene && p?.scene === scene,
    weigh = (e: Omit<SearchHit, 'score'>) => {
      const tonight = e.sessionId === session.id;
      if (e.kind === 'Play') {
        const p = plays.get(e.id);
        return (
          (inScene(p) ? 1.4 : tonight ? 1.25 : e.sessionId ? 0.45 : 1.1) *
          (p && !isPossible(pb, p) ? 0.5 : 1) *
          // A question is about the world; what the players did is a card.
          (asked ? 0.7 : 1)
        );
      }
      if (e.kind === 'Encounter') return tonight ? 1.1 : 0.4;
      if (e.kind === 'Session') return tonight ? 0.6 : 0.3;
      if (e.kind === 'Journal') return 0.4;
      if (e.kind === 'Character') return 1.5;
      // The campaign guide's own cards say again what its pages say.
      if (e.kind === 'Material') return own.has(e.id) ? 1 : 0.5;
      if (e.kind === 'Wiki' && ['NPC', 'Location', 'Faction', 'Item'].includes(e.pageKind || ''))
        return called(e) ? 1.6 : 1;
      return e.kind === 'Handout' || e.kind === 'Map' ? 0.8 : 1;
    };
  return searchCampaign(c, query, 'All', weigh)
    .slice(0, max)
    .map((hit) => {
      const play = hit.kind === 'Play' ? plays.get(hit.id) : undefined;
      return {
        ...hit,
        play,
        label: play
          ? inScene(play)
            ? 'This scene'
            : hit.sessionId === session.id
              ? 'Tonight'
              : hit.sessionId
                ? sessionTag(c, hit.sessionId)
                : 'Anytime'
          : hit.kind === 'Character'
            ? 'Your party'
            : hit.kind === 'Material'
              ? 'Saved idea'
              : hit.kind === 'Event'
                ? 'It happened'
                : hit.kind === 'Creature'
                  ? 'Stat block'
                  : hit.kind === 'Encounter'
                    ? 'Fight'
                    : hit.kind === 'Session'
                      ? 'Session notes'
                      : hit.pageKind || hit.kind,
        // Asked for by name, a page or person answers with how it starts; found by what it says, with that line.
        line:
          (!called(hit) && answerLine(play ? play.response : hit.body, query)) ||
          openingLine(play ? play.response : hit.body, hit.title),
      };
    });
}
