import {
  BookOpen,
  Compass,
  FileText,
  Footprints,
  UserPlus,
  MapPin,
  PenLine,
  Search,
  Sparkles,
  Swords,
  User,
  X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState, type RefObject } from 'react';
import { indexCampaign, type SearchHit } from '../../lib/campaign-search';
import { tripIn, type Asked } from '../../lib/detour';
import { whoIn } from '../../lib/made-up';
import { memoryOf } from '../../lib/memory';
import type { RuleEntry } from '../../lib/rules';
import type { ScenePage } from '../../lib/scene-page';
import { tableSearch, type TableHit } from '../../lib/table-search';
import { appFetch } from '../../lib/transport';
import { searchWords, wordFit } from '../../lib/word-match';
import { useDeskContext } from '../use-desk';

// The one box: it finds what was typed among tonight's cards, the people, pages, fights and rules, and when nothing is
// what the DM meant, it writes the words down or asks Claude about them.
type Row = {
  key: string;
  icon: typeof Search;
  title: string;
  label: string;
  line?: string;
  keys?: string;
  run: () => void;
};
const iconOf = (hit: TableHit): typeof Search =>
  hit.kind === 'Creature' || hit.kind === 'Encounter'
    ? Swords
    : hit.kind === 'Character' || hit.pageKind === 'NPC'
      ? User
      : hit.kind === 'Play'
        ? Compass
        : hit.kind === 'Map' || hit.pageKind === 'Location'
          ? MapPin
          : FileText;
// Rules, spells and creatures from the offline library, looked up a moment after the typing stops.
function useRules(query: string) {
  const [found, setFound] = useState<{ query: string; entries: RuleEntry[] }>({
    query: '',
    entries: [],
  });
  useEffect(() => {
    if (query.length < 3) return;
    let on = true;
    const timer = setTimeout(() => {
      appFetch('/api/rules/search', {
        method: 'POST',
        body: JSON.stringify({
          query,
          kind: 'All',
          source: 'All',
          edition: 'All',
          offset: 0,
          limit: 3,
        }),
      })
        .then(async (r) => {
          const data = r.ok ? ((await r.json()) as { entries: RuleEntry[] }) : { entries: [] };
          if (on) setFound({ query, entries: data.entries.slice(0, 3) });
        })
        .catch(() => {});
    }, 220);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [query]);
  return found.query === query ? found.entries : [];
}
export default function FindBox({
  input,
  scene,
  pages,
  onScene,
  onCard,
  onTrip,
  onPerson,
}: {
  input: RefObject<HTMLInputElement | null>;
  // The scene the table is in: its cards come first.
  scene: string;
  pages: readonly ScenePage[];
  onScene: (scene: string) => void;
  onCard: (id: string, sessionId?: string) => void;
  onTrip: (asked: Asked) => void;
  onPerson: (who: string) => void;
}) {
  const {
      campaign,
      session,
      jot,
      openFight,
      openHit,
      openOutcome,
      openWorkspace,
      showReference,
      coachPrompt,
      setAskMode,
      setAskQuestion,
      setModal,
    } = useDeskContext(),
    [query, setQuery] = useState(''),
    [open, setOpen] = useState(false),
    [picked, setPicked] = useState(0);
  // The campaign's words are cut up while nothing else is going on, so the first search is as quick as the rest.
  useEffect(() => {
    const idle = requestIdleCallback(() => indexCampaign(campaign), { timeout: 3000 });
    return () => cancelIdleCallback(idle);
  }, [campaign]);
  const typed = query.trim(),
    looked = useDeferredValue(typed),
    rules = useRules(looked),
    hits = useMemo(
      () => tableSearch(campaign, session, looked, scene, 7),
      [campaign, session, looked, scene],
    );
  function openIt(hit: TableHit) {
    if (hit.kind === 'Play') onCard(hit.id, hit.sessionId);
    else if (hit.kind === 'Wiki') showReference(hit.id);
    else if (hit.kind === 'Creature') showReference('creature:' + hit.title);
    else if (hit.kind === 'Encounter') openFight(hit.id);
    else if (hit.kind === 'Material') openWorkspace(hit);
    else {
      const event = hit.kind === 'Event' && campaign.events.find((e) => e.id === hit.id);
      if (event) openOutcome(event);
      else openHit(hit);
    }
  }
  // Everything the words could be, best first.
  function rowsFor(asked: string, hits: readonly TableHit[], rules: readonly RuleEntry[]): Row[] {
    const words = asked.length > 2 ? searchWords(asked) : [],
      called = (name: string, by = words) => {
        const named = searchWords(name);
        return by.length > 0 && by.every((w) => named.some((n) => wordFit(n, w) >= 0.8));
      },
      scenes = pages.filter((p) => !!p.scene && called(p.scene)),
      rowOf = (hit: TableHit): Row => ({
        key: hit.kind + hit.id,
        icon: iconOf(hit),
        title: hit.title,
        label: hit.label,
        line: hit.line,
        run: () => openIt(hit),
      }),
      // "They head north to the old lighthouse": a trip there can be made, and comes first when nothing here has that name.
      trip = asked.length > 5 ? tripIn(asked, memoryOf(campaign).roster) : null,
      trips: Row[] = trip
        ? [
            {
              key: 'trip',
              icon: Footprints,
              title: 'Make this trip: ' + trip.place,
              label: '',
              line: 'Something to say, something in the way, and a way back',
              run: () => onTrip(trip),
            },
          ]
        : [],
      place = trip ? searchWords(trip.place) : [],
      unheard = ![...hits, ...pages.filter((p) => !p.trip)].some((x) => called(x.title, place)),
      // "What's the barkeep's name?": the plan may have no barkeep, so one can be made up.
      who = whoIn(asked),
      people: Row[] =
        who === null
          ? []
          : [
              {
                key: 'person',
                icon: UserPlus,
                title: 'Make somebody up' + (who ? ': ' + who : ''),
                label: '',
                line: 'A name, a look, a voice and something they want',
                run: () => onPerson(who),
              },
            ],
      // Someone or somewhere of that name comes before a scene that only mentions them.
      first = hits[0] && hits[0].kind !== 'Play' && called(hits[0].title) ? 1 : 0;
    return asked.length < 2
      ? []
      : [
          ...(unheard ? trips : []),
          ...(who === '' ? people : []),
          ...hits.slice(0, first).map(rowOf),
          ...scenes.slice(0, 2).map((p) => ({
            key: p.scene,
            icon: BookOpen,
            title: p.title,
            label: 'Tonight’s scene',
            line: 'Reads it. The players stay where they are.',
            run: () => onScene(p.scene),
          })),
          ...hits.slice(first).map(rowOf),
          ...rules.slice(0, hits.length > 4 ? 1 : 3).map((r) => ({
            key: 'rule' + r.id,
            icon: BookOpen,
            title: r.name,
            label: r.kind + ', ' + r.source,
            run: () =>
              openWorkspace({
                id: r.id,
                kind: 'Rule',
                title: r.name,
                body: '',
                status: r.source,
                date: '',
                score: 0,
              } as SearchHit),
          })),
          ...(unheard ? [] : trips),
          ...(who === '' ? [] : people),
          {
            key: 'write',
            icon: PenLine,
            title: 'Write it down',
            label: '',
            line: '“' + asked + '”',
            keys: 'Ctrl Enter',
            run: () => jot(asked),
          },
          {
            key: 'ask',
            icon: Sparkles,
            title: 'Ask Claude',
            label: '',
            line: 'Answers from your wiki and what has happened',
            run: () => {
              setAskQuestion(asked);
              setAskMode('ask');
              setModal('ask');
            },
          },
          ...(hits.some((h) => h.play)
            ? []
            : [
                {
                  key: 'respond',
                  icon: Sparkles,
                  title: 'Make a response for this',
                  label: '',
                  line: 'When they did something no card covers',
                  run: () =>
                    coachPrompt(
                      `The players just did this, and no prepared play covers it: ${asked}\nGive me a concise, playable DM response for this scene.`,
                    ),
                },
              ]),
        ];
  }
  const rows = rowsFor(looked, hits, rules),
    at = Math.min(picked, rows.length - 1),
    shown = open && rows.length > 0;
  function clear() {
    setQuery('');
    setOpen(false);
    setPicked(0);
  }
  const run = (row: Row) => {
    clear();
    row.run();
  };
  return (
    <div
      className="find-box"
      role="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <Search size={18} aria-hidden="true" />
      <input
        ref={input}
        role="combobox"
        aria-label="Find, ask, or write it down"
        aria-keyshortcuts="/"
        aria-expanded={shown}
        aria-controls="find-hits"
        aria-autocomplete="list"
        aria-activedescendant={shown ? 'find-hit-' + at : undefined}
        placeholder="Find, ask, or write it down"
        autoComplete="off"
        spellCheck={false}
        maxLength={500}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setPicked(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // The screen's own Escape closes what is under the box; the first press only clears the box.
            e.preventDefault();
            e.stopPropagation();
            if (query) clear();
            else e.currentTarget.blur();
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
            setPicked((at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % (rows.length || 1));
          } else if (e.key === 'Enter' && typed.length > 1) {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
              clear();
              jot(typed);
            } else {
              // The list may still be showing what was typed a moment ago.
              const row =
                looked === typed
                  ? rows[at]
                  : rowsFor(typed, tableSearch(campaign, session, typed, scene, 7), [])[0];
              if (row) run(row);
            }
          }
        }}
      />
      {query ? (
        <button
          type="button"
          className="find-clear"
          aria-label="Clear the box"
          onClick={() => {
            clear();
            input.current?.focus();
          }}
        >
          <X size={17} aria-hidden="true" />
        </button>
      ) : (
        <kbd aria-hidden="true">/</kbd>
      )}
      {shown && (
        <ul className="find-hits" id="find-hits" role="listbox" aria-label="What it could be">
          {rows.map((row, i) => (
            <li
              key={row.key}
              id={'find-hit-' + i}
              role="option"
              aria-selected={i === at}
              className={
                (i ? ['trip', 'person', 'write', 'ask', 'respond'] : []).includes(row.key)
                  ? 'do'
                  : undefined
              }
              // Keeps the box focused, so the press isn't lost to the list closing.
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={() => i !== at && setPicked(i)}
              onClick={() => run(row)}
            >
              <row.icon size={18} aria-hidden="true" />
              <span>
                <strong>{row.title}</strong>
                {row.line && <small>{row.line}</small>}
              </span>
              {row.label && <em>{row.label}</em>}
              {row.keys && <kbd>{row.keys}</kbd>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
