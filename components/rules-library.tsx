'use client';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  BookOpen,
  Search,
  Upload,
  Pin,
  ChevronLeft,
  ChevronRight,
  Shield,
  RefreshCw,
  X,
  Copy,
} from 'lucide-react';
import RuleBody from './rule-body';
import { dragHint, ruleCreature, useFoundryDrag } from './foundry-drag';
import type { Campaign } from '../lib/campaign';
import HomebrewEditor from './homebrew-editor';
import {
  HOMEBREW_LIMIT,
  homebrewFrom,
  homebrewReference,
  withHomebrew,
  withoutHomebrew,
  type HomebrewBlock,
} from '../lib/homebrew';
import { appFetch } from '../lib/transport';
import { count } from '../lib/plural';
import { referenceOf, type RuleEntry, type RuleReference } from '../lib/rules';

// The edition chosen last, so a table that plays 2024 rules does not see every 2014 entry beside it each visit.
const editionKey = 'waypoint:rules-edition';
function savedEdition() {
  try {
    return localStorage.getItem(editionKey) || 'All';
  } catch {
    return 'All';
  }
}
type Results = {
  entries: RuleEntry[];
  total: number;
  offset: number;
  facets: {
    kinds: { value: string }[];
    sources: { value: string }[];
    editions: { value: string }[];
  };
};
const sourceNames: Record<string, string> = {
  PHB: 'Player’s Handbook · 2014',
  DMG: 'Dungeon Master’s Guide · 2014',
  MM: 'Monster Manual · 2014',
  XPHB: 'Player’s Handbook · 2024',
  XDMG: 'Dungeon Master’s Guide · 2024',
  XMM: 'Monster Manual · 2024',
};
const empty: Results = {
  entries: [],
  total: 0,
  offset: 0,
  facets: { kinds: [], sources: [], editions: [] },
};
async function request<T>(path: string, body: unknown): Promise<T> {
  const r = await appFetch('/api/rules/' + path, { method: 'POST', body: JSON.stringify(body) });
  const data = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(data.error || 'The rules library could not be loaded.');
  return data;
}
export default function RulesLibrary({
  pinned,
  onPin,
  onPrompt,
  initialQuery,
  initialId,
  initialKind,
  homebrew = [],
  onHomebrew,
  initialHomebrew,
  campaign,
}: {
  // The campaign, so a creature can be dragged onto Foundry's map while its world is open.
  campaign?: Campaign;
  initialQuery?: string;
  initialId?: string;
  initialKind?: string;
  pinned: RuleReference[];
  onPin: (entry: RuleReference) => void;
  onPrompt: (entry: RuleReference) => void;
  // The campaign's homebrew creatures, and how to change them (with a notice to show, if any).
  homebrew?: HomebrewBlock[];
  onHomebrew?: (fn: (list: HomebrewBlock[]) => HomebrewBlock[], notice?: string) => void;
  // A homebrew creature to open in the editor.
  initialHomebrew?: string;
}) {
  const [bookQuery, setBookQuery] = useState(''),
    [booksOpen, setBooksOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery || ''),
    [kind, setKind] = useState(initialKind || 'All'),
    [source, setSource] = useState('All'),
    [edition, setEdition] = useState(savedEdition),
    [offset, setOffset] = useState(0),
    [revision, setRevision] = useState(0);
  const [results, setResults] = useState<Results>(empty),
    [entry, setEntry] = useState<RuleEntry | null>(null),
    [detailLoading, setDetailLoading] = useState(!!initialId),
    [importing, setImporting] = useState(false),
    [message, setMessage] = useState(''),
    [editing, setEditing] = useState(initialHomebrew || '');
  const mine = homebrew.find((b) => b.id === editing);
  const drag = useFoundryDrag(campaign);
  // A search is "loading" until a result is recorded for the exact filters on screen, so no state is reset when the filters change.
  const requestKey = JSON.stringify([query, kind, source, edition, offset, revision]);
  const [settled, setSettled] = useState({ key: '', error: '' }),
    [actionError, setActionError] = useState<{ key: string; message: string } | null>(null);
  const loading = settled.key !== requestKey;
  const error =
    (loading ? '' : settled.error) || (actionError?.key === requestKey ? actionError.message : '');
  const detailSequence = useRef({ value: 0 }),
    mounted = useRef(true),
    resultsList = useRef<HTMLDivElement>(null),
    detailPanel = useRef<HTMLElement>(null),
    booksPanel = useRef<HTMLDivElement>(null),
    booksToggle = useRef<HTMLButtonElement>(null);
  const filtered = !!query || kind !== 'All' || source !== 'All' || edition !== 'All';
  const chooseBook = (value: string) => {
    setSource(value);
    setQuery('');
    setKind('All');
    setEdition('All');
    setOffset(0);
    setBooksOpen(false);
  };
  const books = results.facets.sources.filter((b) =>
    (sourceNames[b.value] || b.value).toLowerCase().includes(bookQuery.toLowerCase()),
  );
  const clear = () => {
    setQuery('');
    setKind('All');
    setSource('All');
    setEdition('All');
    setOffset(0);
  };
  useEffect(() => {
    try {
      localStorage.setItem(editionKey, edition);
    } catch {
      // Without storage the edition simply starts at All next time.
    }
  }, [edition]);
  useEffect(() => {
    if (resultsList.current) resultsList.current.scrollTop = 0;
  }, [results]);
  useEffect(() => {
    if ((entry || editing) && window.matchMedia('(max-width:899px)').matches) {
      detailPanel.current?.focus({ preventScroll: true });
      detailPanel.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [entry, editing]);
  // Homebrew copies show above the library's results while the filters could include a creature.
  const wanted = query.trim().toLowerCase(),
    shownHomebrew =
      (kind === 'All' || kind === 'Creature') && source === 'All'
        ? homebrew.filter(
            (b) =>
              (edition === 'All' || b.edition === edition) &&
              (!wanted || (b.name + ' ' + b.base).toLowerCase().includes(wanted)),
          )
        : [];
  function editHomebrew(id: string) {
    detailSequence.current.value++;
    setDetailLoading(false);
    setActionError(null);
    setEditing(id);
    if (detailPanel.current) detailPanel.current.scrollTop = 0;
  }
  function copyToHomebrew(from: RuleEntry) {
    if (!onHomebrew) return;
    const block = homebrewFrom(from, homebrew);
    onHomebrew(
      (list) => [...list, block].slice(0, HOMEBREW_LIMIT),
      block.name + ' added to your homebrew. Rename it and change what you like.',
    );
    editHomebrew(block.id);
  }
  useEffect(() => {
    mounted.current = true;
    const sequence = detailSequence.current;
    return () => {
      mounted.current = false;
      sequence.value++;
    };
  }, []);
  useEffect(() => {
    if (!booksOpen) return;
    const away = (e: PointerEvent) => {
      if (
        !booksPanel.current?.contains(e.target as Node) &&
        !booksToggle.current?.contains(e.target as Node)
      )
        setBooksOpen(false);
    };
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setBooksOpen(false);
        booksToggle.current?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [booksOpen]);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void request<Results>('search', { query, kind, source, edition, offset })
        .then((r) => {
          if (!current) return;
          setResults(r);
          setSettled({ key: requestKey, error: '' });
        })
        .catch((e) => {
          if (current)
            setSettled({ key: requestKey, error: e instanceof Error ? e.message : String(e) });
        });
    }, 180);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, kind, source, edition, offset, requestKey]);
  async function open(id: string) {
    setEditing('');
    const sequence = ++detailSequence.current.value;
    setDetailLoading(true);
    setEntry(null);
    setActionError(null);
    if (detailPanel.current) detailPanel.current.scrollTop = 0;
    try {
      const r = await request<RuleEntry>('entry', { id });
      if (sequence === detailSequence.current.value) setEntry(r);
    } catch (e) {
      if (sequence === detailSequence.current.value)
        setActionError({
          key: requestKey,
          message: e instanceof Error ? e.message : 'Could not open reference.',
        });
    } finally {
      if (sequence === detailSequence.current.value) setDetailLoading(false);
    }
  }
  useEffect(() => {
    if (!initialId) return;
    const sequence = ++detailSequence.current.value;
    void request<RuleEntry>('entry', { id: initialId })
      .then((entry) => {
        if (sequence === detailSequence.current.value) setEntry(entry);
      })
      .catch((e) => {
        if (sequence === detailSequence.current.value)
          setActionError({
            key: requestKey,
            message: e instanceof Error ? e.message : 'Could not open reference.',
          });
      })
      .finally(() => {
        if (sequence === detailSequence.current.value) setDetailLoading(false);
      });
    // The component is keyed by the target rule, so this request runs once per destination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);
  async function importPacks() {
    setImporting(true);
    setActionError(null);
    setMessage('');
    try {
      const r = await request<{
        canceled?: boolean;
        written: number;
        skipped: number;
        total: number;
      }>('import', {});
      if (!mounted.current || r.canceled) return;
      setMessage(
        `${count(r.written, 'entry', 'entries')} imported or refreshed. ${count(r.skipped, 'unsupported or inherited entry', 'unsupported or inherited entries')} skipped. ${count(r.total, 'entry', 'entries')} in your library.`,
      );
      clear();
      setRevision((v) => v + 1);
      setEntry(null);
      detailSequence.current.value++;
      setDetailLoading(false);
    } catch (e) {
      if (mounted.current)
        setActionError({
          key: requestKey,
          message: e instanceof Error ? e.message : 'Import failed.',
        });
    } finally {
      if (mounted.current) setImporting(false);
    }
  }
  // Arrow keys walk the result list; Enter or Space opens the focused reference.
  function walkResults(e: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const buttons = [
        ...e.currentTarget.querySelectorAll<HTMLButtonElement>('button.rule-result:not(:disabled)'),
      ],
      at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    buttons[
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? buttons.length - 1
          : Math.max(0, Math.min(buttons.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))
    ].focus();
  }
  return (
    <section className="rules-library">
      {error && (
        <div className="alert" role="alert">
          {error}
          <button className="text-button" onClick={() => setRevision((v) => v + 1)}>
            <RefreshCw size={13} />
            Retry search
          </button>
        </div>
      )}
      {message && (
        <p className="info-box" role="status">
          {message}
        </p>
      )}
      <div className="rules-toolbar">
        <div className="rules-search">
          <Search size={17} />
          <input
            aria-label="Search rules"
            placeholder="A spell, creature, item, condition…"
            value={query}
            maxLength={200}
            onChange={(e) => {
              setQuery(e.target.value);
              setOffset(0);
            }}
          />
          {query && (
            <button
              className="icon-button"
              aria-label="Clear rules search"
              onClick={() => {
                setQuery('');
                setOffset(0);
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
        {(
          [
            ['Type', kind, setKind, results.facets.kinds],
            ['Edition', edition, setEdition, results.facets.editions],
            ['Book', source, setSource, results.facets.sources],
          ] as const
        ).map(([label, value, set, options]) => (
          <label className="rules-select" key={label}>
            <span>{label}</span>
            <select
              aria-label={'Filter rules by ' + label.toLowerCase()}
              value={value}
              onChange={(e) => {
                set(e.target.value);
                setOffset(0);
              }}
            >
              <option value="All">All</option>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {label === 'Book' ? sourceNames[o.value] || o.value : o.value}
                </option>
              ))}
            </select>
          </label>
        ))}
        <div className="rules-books">
          <button
            ref={booksToggle}
            className="button"
            aria-expanded={booksOpen}
            aria-controls="rules-book-panel"
            onClick={() => setBooksOpen((v) => !v)}
          >
            <BookOpen size={15} />
            Browse books <span>{results.facets.sources.length}</span>
          </button>
          {booksOpen && (
            <div
              id="rules-book-panel"
              ref={booksPanel}
              className="rules-books-panel"
              role="group"
              aria-label="Browse books"
            >
              <label htmlFor="book-search">Find a book</label>
              <input
                id="book-search"
                type="search"
                autoFocus
                placeholder="Search book titles…"
                value={bookQuery}
                onChange={(e) => setBookQuery(e.target.value)}
              />
              <div className="rules-book-grid">
                {books.map((book) => (
                  <button
                    key={book.value}
                    aria-pressed={source === book.value}
                    onClick={() => chooseBook(book.value)}
                  >
                    <BookOpen size={16} />
                    <span>{sourceNames[book.value] || book.value}</span>
                  </button>
                ))}
              </div>
              {!books.length && <p>No books match that title.</p>}
              <p>Choosing a book clears the other filters so you can browse all its references.</p>
            </div>
          )}
        </div>
        <div className="rules-import-actions">
          <button className="button" disabled={importing} onClick={() => void importPacks()}>
            <Upload size={16} />
            {importing ? 'Importing…' : 'Import JSON'}
          </button>
        </div>
      </div>
      <div className="rules-layout">
        <section className="rules-results paper" aria-label="Rules results" aria-busy={loading}>
          <header className="rules-list-head">
            <span role="status">
              {loading
                ? 'Searching your library…'
                : `${results.total.toLocaleString()} matching ${results.total === 1 ? 'reference' : 'references'}`}
            </span>
            <div>
              {filtered && (
                <button className="text-button" onClick={clear}>
                  <X size={12} />
                  Reset filters
                </button>
              )}
              <span>
                <Shield size={13} />
                Works with AI off
              </span>
            </div>
          </header>
          {source !== 'All' && (
            <div className="rules-book-active">
              <BookOpen size={16} />
              <span>
                Browsing <strong>{sourceNames[source] || source}</strong>
              </span>
              <button
                aria-label="Clear book filter"
                onClick={() => {
                  setSource('All');
                  setOffset(0);
                }}
              >
                <X size={15} />
                All books
              </button>
            </div>
          )}
          <div className="rules-list" ref={resultsList} onKeyDown={walkResults}>
            {shownHomebrew.length > 0 && <p className="rules-group-label">Your homebrew</p>}
            {shownHomebrew.map((b) => (
              <button
                className={'rule-result homebrew-result ' + (mine?.id === b.id ? 'selected' : '')}
                aria-pressed={mine?.id === b.id}
                key={b.id}
                onClick={() => editHomebrew(b.id)}
                {...(drag
                  ? { ...drag(ruleCreature({ ...b, source: 'Homebrew' })), title: dragHint }
                  : {})}
              >
                <span>
                  <small>
                    <span>Homebrew</span>
                    <span className="rule-edition">CR {b.cr || '?'}</span>
                    <span>from {b.base}</span>
                    {pinned.some((r) => r.id === b.id) && (
                      <Pin size={11} aria-label="Pinned to this session" />
                    )}
                  </small>
                  <strong>{b.name}</strong>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
            {shownHomebrew.length > 0 && results.entries.length > 0 && (
              <p className="rules-group-label">Library</p>
            )}
            {!loading && !error && !results.entries.length && !shownHomebrew.length && (
              <div className="empty">
                <BookOpen size={30} />
                <h3>No matching references.</h3>
                <p>Try another name, or clear the edition and source filters.</p>
                <button className="button" onClick={clear}>
                  Clear filters
                </button>
              </div>
            )}
            {results.entries.map((e) => (
              <button
                disabled={loading}
                className={'rule-result ' + (!mine && entry?.id === e.id ? 'selected' : '')}
                aria-pressed={!mine && entry?.id === e.id}
                key={e.id}
                onClick={() => void open(e.id)}
                {...(drag && e.kind === 'Creature'
                  ? { ...drag(ruleCreature(e)), title: dragHint }
                  : {})}
              >
                <span>
                  <small>
                    <span>{e.kind}</span>
                    <span className="rule-edition">{e.edition}</span>
                    <span title={sourceNames[e.source] || e.source}>{e.source}</span>
                    {pinned.some((r) => r.id === e.id) && (
                      <Pin size={11} aria-label="Pinned to this session" />
                    )}
                  </small>
                  <strong>{e.name}</strong>
                  {e.summary && <span>{e.summary}</span>}
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
          {results.total > 50 && (
            <div className="rules-pagination">
              <button
                aria-label="Previous rules page"
                className="button"
                disabled={loading || offset === 0}
                onClick={() => setOffset((v) => Math.max(0, v - 50))}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {offset + 1}–{Math.min(offset + 50, results.total)} of {results.total}
              </span>
              <button
                aria-label="Next rules page"
                className="button"
                disabled={loading || offset + 50 >= results.total}
                onClick={() => setOffset((v) => v + 50)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </section>
        <article
          ref={detailPanel}
          tabIndex={-1}
          className="rule-detail paper"
          aria-label="Reference details"
          aria-busy={detailLoading}
        >
          {mine ? (
            <HomebrewEditor
              key={mine.id}
              block={mine}
              pinState={
                pinned.some((r) => r.id === mine.id)
                  ? 'pinned'
                  : pinned.length >= 6
                    ? 'full'
                    : 'free'
              }
              onChange={(next) => onHomebrew?.((list) => withHomebrew(list, next))}
              onRemove={() => {
                onHomebrew?.(
                  (list) => withoutHomebrew(list, mine.id),
                  mine.name + ' removed from your homebrew.',
                );
                setEditing('');
              }}
              onPin={() => onPin(homebrewReference(mine))}
              onPrompt={() => onPrompt(homebrewReference(mine))}
              onOriginal={mine.from ? () => void open(mine.from!) : undefined}
            />
          ) : detailLoading ? (
            <p role="status">Opening reference…</p>
          ) : entry ? (
            <>
              <span className="eyebrow">
                {entry.kind} · {entry.edition}
              </span>
              <h2>{entry.name}</h2>
              <p className="rule-source">
                <button
                  className="rule-book-link"
                  title="Browse all references from this book"
                  onClick={() => chooseBook(entry.source)}
                >
                  <BookOpen size={14} />
                  {sourceNames[entry.source] || entry.source}
                </button>
                {entry.page ? ' · page ' + entry.page : ''} · Structured JSON
              </p>
              {entry.summary && <p className="rule-summary">{entry.summary}</p>}
              <div className="rule-actions">
                <button
                  className="button primary"
                  disabled={pinned.some((r) => r.id === entry.id) || pinned.length >= 6}
                  onClick={() => onPin(referenceOf(entry))}
                >
                  <Pin size={14} />
                  {pinned.some((r) => r.id === entry.id)
                    ? 'On this session’s desk'
                    : pinned.length >= 6
                      ? 'Six references pinned'
                      : 'Pin to session'}
                </button>
                <button className="button" onClick={() => onPrompt(referenceOf(entry))}>
                  Use in a prompt
                </button>
                {entry.kind === 'Creature' && onHomebrew && (
                  <button
                    className="button"
                    disabled={homebrew.length >= HOMEBREW_LIMIT}
                    title="Copy this creature into the campaign to rename and reskin it"
                    onClick={() => copyToHomebrew(entry)}
                  >
                    <Copy size={14} />
                    {homebrew.length >= HOMEBREW_LIMIT
                      ? HOMEBREW_LIMIT + ' homebrew creatures'
                      : 'Make a homebrew copy'}
                  </button>
                )}
              </div>
              {entry.warnings.map((w) => (
                <p className="rule-warning" key={w}>
                  {w}
                </p>
              ))}
              <RuleBody body={entry.body} />
            </>
          ) : (
            <div className="rules-placeholder">
              <BookOpen size={35} />
              <h3>Pick a rule to read</h3>
              <p>
                Select a reference to view its rules and source. Pinning adds a snapshot to the
                current session without creating a campaign event. Pin up to six references to
                include them in future AI requests.
              </p>
            </div>
          )}
        </article>
      </div>
      <details className="rules-credits">
        <summary>Library sources, coverage & attribution</summary>
        <div>
          <p>
            Import dnd-data record arrays or 5etools JSON packs. Entries retain their book and
            publisher; edition stays unspecified unless explicitly identified. The dnd-data
            collection includes third-party material. Book titles describe sources, not complete
            digital books. Duplicate names within the same publisher, book and category update the
            existing reference.
          </p>
          <p>
            The bundled library contains SRD-marked core entries from 5etools, separated by source
            and edition. Shared item definitions and linked entries are not automatically expanded.
            Imports support spells, creatures, items, conditions, feats, backgrounds, species,
            actions, rules, features, rewards, traps, hazards, senses, skills, languages, objects,
            tables, vehicles, weapon masteries, classes, subclasses and their features. Records
            using unresolved _copy inheritance are skipped. Reimporting updates matching type,
            source and name. Bundled library updates add missing entries without replacing your
            imported versions. The shared library is stored locally in rules.sqlite; pinned
            snapshots are included in campaign backups.
          </p>
          <p>
            This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by
            Wizards of the Coast LLC, available at
            https://dnd.wizards.com/resources/systems-reference-document, and material from the
            System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, available at
            https://www.dndbeyond.com/srd. Both are licensed under the Creative Commons Attribution
            4.0 International License, available at
            https://creativecommons.org/licenses/by/4.0/legalcode.
          </p>
          <p>
            Structured data: github.com/5etools-mirror-3/5etools-src. Waypoint simplifies
            formatting, uses SRD aliases, and omits supplemental sourcebook text, images and
            unresolved inherited records from its starter pack. Independent and not endorsed by
            Wizards of the Coast or 5etools.
          </p>
        </div>
      </details>
    </section>
  );
}
