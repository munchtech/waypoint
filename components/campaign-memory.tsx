'use client';
import { searchCampaign, type SearchHit } from '../lib/campaign-search';
import MentionTextarea from './mention-textarea';
import MentionedIn from './mentioned-in';
import BookText from './book-text';
import { useNoteDraft } from './use-note-draft';
import { pageOf, useWikiDraft } from './use-wiki-draft';
import WorldSketch from './world-sketch';
import DocImport from './doc-import';
import { plainPreview } from '../lib/plain-text';
import { bookOrder } from '../lib/book-order';
import { likeNames } from '../lib/conflicts';
import { bargainDue, daysOf, settleBargain, whenDue } from '../lib/game-days';
import DayLine from './day-line';
import { pageName } from '../lib/page-name';
import { lootTemplate } from '../lib/roll-tables';
import { standingText } from '../lib/standing';
import { useEffect, useState } from 'react';
import {
  BookOpen,
  FileText,
  Plus,
  Search,
  Sparkles,
  Check,
  Undo2,
  Lock,
  ArrowRight,
  Send,
  Dices,
  FileUp,
  TriangleAlert,
} from 'lucide-react';
import { pageDraft, type WikiDraft } from '../lib/player-site';
import type { Campaign } from '../lib/campaign';
import { ProgressClock } from './progress-clock';
import { useThingDrag } from './foundry-drag';
import {
  memoryOf,
  draftPage,
  pageKinds,
  factStates,
  groundedProposals,
  plannerLevers,
  toggleLever,
  removeTableMarker,
  type Memory,
  type WikiPage,
} from '../lib/memory';

// How a page connects to its related pages, keeping only pages still related and labels with words in them.
const relationsFor = (page: Pick<WikiPage, 'relations'>, related: string[]) => {
  const kept = Object.entries(page.relations || {})
    .map(([id, label]) => [id, label.trim()] as const)
    .filter(([id, label]) => label && related.includes(id));
  return kept.length ? Object.fromEntries(kept) : undefined;
};
type Props = {
  campaign: Campaign;
  sessionId: string;
  section: 'Session journal' | 'World wiki' | 'Next session';
  initialId?: string;
  onReview: (sourceId?: string) => void;
  onOpenHit: (hit: SearchHit) => void;
  busy: boolean;
  update: (fn: (c: Campaign) => Campaign) => void;
  generate: (
    mode: string,
    prompt: string,
    extra?: Record<string, unknown>,
  ) => Promise<{
    summary: string;
    cards: { title: string; kind: string; body: string; readAloud: string }[];
  } | null>;
  next: () => void;
  seedPage?: WikiPage | null;
  onSeedUsed?: () => void;
  onSendToWiki?: (draft: WikiDraft) => void;
  // Opens a later session that is already written (a campaign pack writes them all), instead of drafting one.
  onOpenSession?: (id: string) => void;
};
export default function CampaignMemory({
  campaign,
  sessionId,
  section,
  initialId,
  onReview,
  onOpenHit,
  busy,
  update,
  generate,
  next,
  seedPage,
  onSeedUsed,
  onSendToWiki,
  onOpenSession,
}: Props) {
  const {
    draft,
    setDraft,
    openPage,
    clearDraft,
    discardEdits,
    edited,
    failure: draftFailure,
    recovered,
  } = useWikiDraft(campaign, initialId);
  const at = campaign.sessions.findIndex((s) => s.id === sessionId),
    after = at >= 0 ? campaign.sessions[at + 1] : undefined,
    written = onOpenSession && after;
  // A page card drags onto Foundry's map (components/foundry-drag).
  const drag = useThingDrag(campaign);
  const m = memoryOf(campaign),
    [order, setOrder] = useState('campaign'),
    [pageKind, setPageKind] = useState(''),
    [query, setQuery] = useState(''),
    [selected, setSelected] = useState(initialId || ''),
    [note, setNote] = useNoteDraft(campaign.id, sessionId),
    [message, setMessage] = useState(''),
    [sketching, setSketching] = useState(false),
    [importing, setImporting] = useState(false);
  // The planner's loose threads: what is still open in the wiki.
  const threads = m.pages.filter(
    (p) => p.status === 'Unresolved' || p.status === 'Planned' || p.kind === 'Quest',
  );
  // A table marker can start a wiki draft. It opens for review and is saved only when the DM saves it.
  const [adoptedSeed, setAdoptedSeed] = useState<WikiPage | null>(null);
  if (seedPage && seedPage !== adoptedSeed) {
    setAdoptedSeed(seedPage);
    setDraft(seedPage);
    setMessage(
      'Draft started from your table marker. Review it, then save the page; it stays a draft until then.',
    );
  }
  useEffect(() => {
    if (seedPage) onSeedUsed?.();
  }, [seedPage, onSeedUsed]);
  const mutate = (fn: (m: Memory) => Memory) => update((c) => ({ ...c, memory: fn(memoryOf(c)) }));
  const usedKinds = pageKinds.filter((k) => m.pages.some((p) => p.kind === k)),
    shownKind = usedKinds.find((k) => k === pageKind),
    shownPages = bookOrder(m.pages).filter(
      (p) =>
        (!shownKind || p.kind === shownKind) &&
        (p.title + p.aliases + p.body + p.kind).toLowerCase().includes(query.trim().toLowerCase()),
    );
  // Another page of this name, or for a new page somebody whose name is close to it.
  const alike = draft && likeNames(campaign, draft),
    [twin] = alike?.same || [],
    [close] = alike && !m.pages.some((p) => p.id === draft.id) ? alike.near : [],
    like = twin ? { ...twin, same: true } : close && { ...close, same: false };
  const source = m.notes.find((n) => n.id === selected);
  const bargains = (m.bargains || []).filter((b) => b.status === 'Open');
  const openMarkers = (m.markers || [])
    .filter((k) => k.kind === 'Promise' || k.kind === 'Follow up')
    .slice()
    .reverse();
  // The open page's related pages, in the order they were added.
  const related = (draft?.related || []).flatMap((id) => m.pages.find((p) => p.id === id) || []);
  function relate(pages: WikiPage[]) {
    if (!draft) return;
    const ids = pages.map((p) => p.id);
    setDraft({ ...draft, related: ids, relations: relationsFor(draft, ids) });
  }
  const newPage = () => setDraft(draftPage({ title: '', kind: 'NPC', body: '' }));
  // A d20 loot table to adjust: it rolls wherever it shows (lib/roll-tables).
  const newLootTable = () =>
    setDraft({
      ...draftPage({ title: 'Loot table', kind: 'Item', body: lootTemplate }),
      status: 'Planned',
    });
  function savePage() {
    if (!draft?.title.trim()) return;
    const current = m.pages.find((p) => p.id === draft.id);
    if (current && current.updated !== draft.updated) {
      setMessage(
        'This wiki page changed after you opened it. Copy any text you want to keep, then choose Discard changes to see the latest version.',
      );
      return;
    }
    mutate((memory) => {
      const old = memory.pages.find((p) => p.id === draft.id);
      const page = {
        ...pageOf(draft, old),
        // Standing moves in the hub (Faction standing), so the saved page keeps its latest value, not the draft's copy.
        standing: old?.standing,
        relations: relationsFor(draft, draft.related || []),
        title: draft.title.trim(),
        updated: new Date().toISOString(),
        history: old
          ? [
              {
                sourceId: old.sourceId,
                quote: old.quote,
                body: old.body,
                status: old.status,
                visibility: old.visibility,
                date: old.updated,
              },
              ...old.history,
            ]
          : [],
      };
      return {
        ...memory,
        pages: old
          ? memory.pages.map((p) => (p.id === page.id ? page : p))
          : [page, ...memory.pages],
      };
    });
    clearDraft();
    setMessage('Wiki saved. Future preparation uses this page with its fact status.');
  }
  async function extract(id: string) {
    const note = m.notes.find((n) => n.id === id);
    if (!note) return;
    const result = await generate('memory', note.text, { sourceNoteId: id });
    if (!result) return;
    const proposals = groundedProposals(result.cards, note.text);
    mutate((memory) => ({
      ...memory,
      notes: memory.notes.map((n) =>
        n.id === id
          ? {
              ...n,
              summary: result.summary,
              proposals: [
                ...n.proposals,
                ...proposals.filter(
                  (p) =>
                    !n.proposals.some(
                      (old) =>
                        old.title.toLowerCase() === p.title.toLowerCase() && old.body === p.body,
                    ),
                ),
              ],
            }
          : n,
      ),
    }));
    setMessage(
      proposals.length
        ? 'Check each find against its quote from your notes before it goes in the wiki.'
        : 'Nothing found could be matched to a quote in your notes. Your notes are saved; add wiki pages by hand if you like.',
    );
  }
  // What a drafted session should have in it. Asked for only when there is a session to draft.
  const planner = (
    <>
      <fieldset className="lever-group">
        <legend>More of this next time</legend>
        <div className="chips">
          {plannerLevers.map((l) => {
            const on = (m.planner.levers || []).includes(l.id);
            return (
              <button
                type="button"
                key={l.id}
                className={on ? 'chosen' : ''}
                aria-pressed={on}
                onClick={() =>
                  mutate((mem) => ({
                    ...mem,
                    planner: {
                      ...mem.planner,
                      levers: toggleLever(mem.planner.levers || [], l.id),
                    },
                  }))
                }
              >
                {l.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label>
        How long is the session?
        <input
          value={m.planner.duration}
          maxLength={200}
          placeholder="About three hours"
          onChange={(e) =>
            mutate((mem) => ({
              ...mem,
              planner: { ...mem.planner, duration: e.target.value },
            }))
          }
        />
      </label>
      {(['focus', 'spotlight', 'locked'] as const).map((key) => (
        <label key={key}>
          {
            {
              focus: 'What should it focus on?',
              spotlight: 'Whose character gets the spotlight?',
              locked: 'What must stay true (facts and scenes to keep)',
            }[key]
          }
          <MentionTextarea
            rows={key === 'locked' ? 4 : 2}
            value={m.planner[key]}
            maxLength={3000}
            onChange={(e) =>
              mutate((mem) => ({
                ...mem,
                planner: { ...mem.planner, [key]: e.target.value },
              }))
            }
          />
        </label>
      ))}
      <div className="flow-actions">
        <button className="button primary" disabled={busy} onClick={next}>
          <Sparkles size={16} />{' '}
          {after ? 'Draft a new session at the end' : 'Draft the next session'}{' '}
          <ArrowRight size={16} />
        </button>
      </div>
    </>
  );
  return (
    <div className="memory-workspace">
      {message && (
        <div className="info-box" role="status">
          {message}
        </div>
      )}
      {section === 'Next session' ? (
        <div className="content-grid">
          <section className="paper">
            <span className="eyebrow">{written ? 'NEXT SESSION' : 'PLAN SESSION ' + (at + 2)}</span>
            <h2>What happens next?</h2>
            {written ? (
              <>
                <div className="next-written">
                  <span>
                    <small>Already written</small>
                    <strong>{written.title}</strong>
                  </span>
                  <button className="button primary" onClick={() => onOpenSession?.(written.id)}>
                    Open its prep <ArrowRight size={15} />
                  </button>
                </div>
                <DayLine campaign={campaign} />
                <details className="plan-another">
                  <summary>Draft a different session with Claude</summary>
                  {planner}
                </details>
              </>
            ) : (
              <>
                <p className="muted">
                  Pick what you want more of and fill in what matters. Waypoint drafts the session
                  from what actually happened at your table.
                </p>
                {planner}
              </>
            )}
          </section>
          <section className="paper">
            {campaign.sessions
              .filter(
                (s) =>
                  s.debrief &&
                  (s.debrief.remember || s.debrief.openQuestions || s.debrief.nextFocus),
              )
              .slice(-3)
              .reverse()
              .map((s) => (
                <div className="planner-debrief" key={s.id}>
                  <span className="eyebrow">
                    YOUR WRAP-UP NOTES{s.done ? '' : ' · NOT FINISHED'}
                  </span>
                  <h3>{s.title}</h3>
                  {s.debrief!.remember && (
                    <p>
                      <strong>What worked</strong>
                      {s.debrief!.remember}
                    </p>
                  )}
                  {s.debrief!.openQuestions && (
                    <p>
                      <strong>Open questions</strong>
                      {s.debrief!.openQuestions}
                    </p>
                  )}
                  {s.debrief!.nextFocus && (
                    <p>
                      <strong>Next time</strong>
                      {s.debrief!.nextFocus}
                    </p>
                  )}
                </div>
              ))}
            {openMarkers.length > 0 && (
              <>
                <h3>Follow-ups from the table</h3>
                <p className="muted">
                  Promises and follow-ups you marked during play. Dismiss each one once it’s
                  handled.
                </p>
                {openMarkers.map((k) => (
                  <article className="memory-thread" key={k.id}>
                    <span className="pill neutral">{k.kind}</span>
                    <h3>
                      {campaign.sessions.find((s) => s.id === k.sessionId)?.title ||
                        'Earlier session'}
                    </h3>
                    <p>{k.text || 'No note added.'}</p>
                    <button
                      className="text-button"
                      onClick={() => mutate((mem) => removeTableMarker(mem, k.id))}
                    >
                      Dismiss
                    </button>
                  </article>
                ))}
              </>
            )}
            <h3>Loose threads</h3>
            {bargains.map((b) => {
              const due = bargainDue(campaign, b.id);
              return (
                <article className="memory-thread" key={b.id}>
                  <span className="pill neutral">Bargain</span>
                  <h3>{b.with}</h3>
                  <p>{b.terms}</p>
                  {due && (
                    <p>
                      Due {whenDue(due, daysOf(campaign))}, on day {due.day}.
                    </p>
                  )}
                  <div className="row-actions">
                    {(['Kept', 'Broken'] as const).map((status) => (
                      <button
                        className="text-button"
                        key={status}
                        onClick={() => update((c) => settleBargain(c, b.id, status, sessionId))}
                      >
                        {status === 'Kept' ? 'They kept it' : 'They broke it'}
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
            {threads.length > 0 && (
              <p className="muted tiny">Tick the ones you want in the next session.</p>
            )}
            {threads.map((p) => (
              <article className="memory-thread thread-pick" key={p.id}>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={m.planner.threadIds?.includes(p.id) || false}
                    onChange={(e) =>
                      mutate((mem) => ({
                        ...mem,
                        planner: {
                          ...mem.planner,
                          threadIds: e.target.checked
                            ? [...(mem.planner.threadIds || []), p.id]
                            : (mem.planner.threadIds || []).filter((id) => id !== p.id),
                        },
                      }))
                    }
                  />
                  <span>
                    <small>{p.status}</small>
                    <strong>{p.title}</strong>
                  </span>
                </label>
                <p>{plainPreview(p.body, 240)}</p>
                {p.clock && (
                  <div className="info-box clock-note">
                    <ProgressClock value={p.clock.progress} max={6} size={24} />
                    <span>
                      Clock {p.clock.progress}/6 · {p.clock.stakes}
                    </span>
                  </div>
                )}
              </article>
            ))}
            {!threads.length && !bargains.length && (
              <p className="muted">
                Open bargains, unfinished quests and open questions in your wiki show up here.
              </p>
            )}
            <div className="info-box">
              <Lock size={16} /> A drafted session is only a plan. It never changes what already
              happened in your campaign.
            </div>
          </section>
        </div>
      ) : section === 'World wiki' ? (
        <>
          <div className="search-row wiki-tools">
            <Search size={18} />
            <input
              aria-label="Search wiki"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find people, places, promises or aliases…"
            />
            {usedKinds.length > 1 && (
              <select
                aria-label="Wiki page kind"
                value={shownKind || ''}
                onChange={(e) => setPageKind(e.target.value)}
              >
                <option value="">Every kind</option>
                {usedKinds.map((k) => (
                  <option key={k} value={k}>
                    {k} · {m.pages.filter((p) => p.kind === k).length}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Wiki order"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            >
              <option value="campaign">Campaign order</option>
              <option value="title">Title order</option>
            </select>
            <button className="button" onClick={() => setImporting(true)}>
              <FileUp size={16} /> Import a document
            </button>
            <button className="button" onClick={newLootTable}>
              <Dices size={16} /> New loot table
            </button>
            <button className="button primary" onClick={newPage}>
              <Plus size={16} /> New page
            </button>
          </div>
          <div className="memory-columns">
            <section className="wiki-cards">
              {importing && (
                <div className="paper doc-import-panel">
                  <h3>Import a document</h3>
                  <DocImport
                    campaign={campaign}
                    update={update}
                    onCancel={() => setImporting(false)}
                    onDone={(n) => {
                      setImporting(false);
                      setMessage(
                        n
                          ? `${n} ${n === 1 ? 'page' : 'pages'} added from your document.`
                          : 'Nothing to add.',
                      );
                    }}
                  />
                </div>
              )}
              {shownPages
                .sort((a, b) =>
                  order === 'title'
                    ? pageName(a).localeCompare(pageName(b), undefined, {
                        numeric: true,
                        sensitivity: 'base',
                      })
                    : 0,
                )
                .map((p) => (
                  <button
                    className="paper wiki-card"
                    key={p.id}
                    onClick={() => openPage(p)}
                    {...drag?.({ page: p })}
                  >
                    <span className="eyebrow">
                      {p.kind} · {p.status}
                      {p.standing && ' · ' + standingText(p.standing.value)}
                    </span>
                    <h3>{pageName(p)}</h3>
                    <p>{plainPreview(p.body, 220)}</p>
                    {p.visibility === 'Party knows' && <small>Party knows</small>}
                  </button>
                ))}
              {m.pages.length > 0 && !shownPages.length && (
                <div className="paper empty">
                  <h3>No pages match.</h3>
                  <button
                    className="button"
                    onClick={() => {
                      setQuery('');
                      setPageKind('');
                    }}
                  >
                    Clear wiki search
                  </button>
                </div>
              )}
              {!m.pages.length &&
                !importing &&
                (sketching ? (
                  <div className="paper">
                    <h3>Sketch your world</h3>
                    <WorldSketch
                      campaign={campaign}
                      update={update}
                      onCancel={() => setSketching(false)}
                      onDone={(n) => {
                        setSketching(false);
                        setMessage(
                          n
                            ? `${n} ${n === 1 ? 'page' : 'pages'} added, linked to each other.`
                            : 'Nothing to add.',
                        );
                      }}
                    />
                  </div>
                ) : (
                  <div className="paper empty">
                    <BookOpen size={30} />
                    <h3>No wiki pages yet</h3>
                    <p>
                      Sketch the basics in a few lines, bring in a document you already have, or add
                      a page. Rumors and plans are kept apart from confirmed facts.
                    </p>
                    <div className="empty-actions">
                      <button className="button primary" onClick={() => setSketching(true)}>
                        Sketch your world
                      </button>
                      <button className="button" onClick={() => setImporting(true)}>
                        Import a document
                      </button>
                      <button className="button" onClick={newPage}>
                        Create a page
                      </button>
                    </div>
                  </div>
                ))}
            </section>
            {draft && (
              <section className="paper wiki-editor">
                <div className="section-title">
                  <h3>Edit wiki page</h3>
                  <span className="row-actions">
                    {edited && (
                      <button className="text-button" onClick={discardEdits}>
                        Discard changes
                      </button>
                    )}
                    <button className="text-button" onClick={() => setDraft(null)}>
                      {edited ? 'Close & keep draft' : 'Close'}
                    </button>
                  </span>
                </div>
                <p className="wiki-draft-status" role="status">
                  {draftFailure ||
                    (recovered
                      ? 'Recovered unfinished edits.'
                      : 'Unfinished edits are kept on this computer.')}
                </p>
                <label>
                  Name
                  <input
                    value={draft.title}
                    maxLength={160}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </label>
                {like && (
                  <p className="wiki-like" role="status">
                    <TriangleAlert size={15} aria-hidden="true" />
                    <span>
                      {like.same
                        ? like.page
                          ? 'There’s already a page called '
                          : 'There’s already somebody in the party called '
                        : draft.title.trim() + ' is easy to mix up with '}
                      {like.page ? (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => openPage(like.page!)}
                        >
                          {like.name}
                        </button>
                      ) : (
                        like.name
                      )}
                      .
                    </span>
                  </p>
                )}
                <div className="two-cols">
                  <label>
                    Kind
                    <select
                      value={draft.kind}
                      onChange={(e) =>
                        setDraft({ ...draft, kind: e.target.value as WikiPage['kind'] })
                      }
                    >
                      {pageKinds.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Fact status
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setDraft({ ...draft, status: e.target.value as WikiPage['status'] })
                      }
                    >
                      {factStates.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Visibility
                  <select
                    value={draft.visibility}
                    onChange={(e) =>
                      setDraft({ ...draft, visibility: e.target.value as WikiPage['visibility'] })
                    }
                  >
                    <option>DM only</option>
                    <option>Party knows</option>
                  </select>
                </label>
                <label>
                  Aliases
                  <input
                    value={draft.aliases}
                    placeholder="Other names, separated by commas"
                    title="Names with a capital (or more than one word) link in your notes. A single lower-case word only helps search find the page."
                    onChange={(e) => setDraft({ ...draft, aliases: e.target.value })}
                  />
                </label>
                <label>
                  What is known?
                  <MentionTextarea
                    rows={9}
                    maxLength={12000}
                    value={draft.body}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  />
                </label>
                <details>
                  <summary>Preview formatting</summary>
                  <BookText text={draft.body} />
                </details>
                {m.pages.some((p) => p.id === draft.id) && (
                  <MentionedIn
                    key={draft.id}
                    target={draft.id}
                    pages={m.pages}
                    notes={m.notes}
                    onOpenPage={(id) => {
                      const page = m.pages.find((p) => p.id === id);
                      if (page) openPage(page);
                    }}
                  />
                )}
                {draft.sourceId && (
                  <details>
                    <summary>
                      Source:{' '}
                      {m.notes.find((n) => n.id === draft.sourceId)?.title || 'Imported source'}
                    </summary>
                    <blockquote className="source-quote">{draft.quote}</blockquote>
                    <p className="prose">{m.notes.find((n) => n.id === draft.sourceId)?.text}</p>
                    {m.notes.some((n) => n.id === draft.sourceId) && (
                      <button
                        className="text-button"
                        onClick={() =>
                          onOpenHit(
                            searchCampaign(campaign, '', 'Journal').find(
                              (h) => h.id === draft.sourceId,
                            )!,
                          )
                        }
                      >
                        Open source note <ArrowRight size={14} />
                      </button>
                    )}
                  </details>
                )}
                <fieldset className="relation-labels">
                  <legend>Related pages</legend>
                  {related.map((other) => (
                    <div className="relation-row" key={other.id}>
                      <label>
                        {pageName(other)}
                        <input
                          maxLength={80}
                          placeholder="How they connect, e.g. owes money to"
                          value={draft.relations?.[other.id] || ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              relations: { ...draft.relations, [other.id]: e.target.value },
                            })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="text-button"
                        aria-label={'Remove ' + pageName(other) + ' from related pages'}
                        onClick={() => relate(related.filter((p) => p !== other))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <select
                    aria-label="Add a related page"
                    value=""
                    onChange={(e) => {
                      const page = m.pages.find((p) => p.id === e.target.value);
                      if (page) relate([...related, page]);
                    }}
                  >
                    <option value="">Add a related page…</option>
                    {m.pages
                      .filter((p) => p.id !== draft.id && !related.includes(p))
                      .map((p) => ({ id: p.id, name: pageName(p) }))
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  {related.length > 0 && (
                    <small>
                      How they connect is optional. It shows on the relationship web in the campaign
                      hub.
                    </small>
                  )}
                </fieldset>
                {(draft.kind === 'Quest' || draft.kind === 'Faction') && (
                  <>
                    <div className="clock-edit">
                      <ProgressClock
                        value={draft.clock?.progress || 0}
                        max={6}
                        size={52}
                        set={(progress) =>
                          setDraft({
                            ...draft,
                            clock: { progress, stakes: draft.clock?.stakes || '' },
                          })
                        }
                      />
                      <label>
                        Progress clock · {draft.clock?.progress || 0} / 6
                        <input
                          type="range"
                          min="0"
                          max="6"
                          value={draft.clock?.progress || 0}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              clock: {
                                progress: Number(e.target.value),
                                stakes: draft.clock?.stakes || '',
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                    <label>
                      What happens when this clock fills?
                      <textarea
                        rows={2}
                        value={draft.clock?.stakes || ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            clock: { progress: draft.clock?.progress || 0, stakes: e.target.value },
                          })
                        }
                      />
                    </label>
                  </>
                )}
                <button
                  className="button primary"
                  onClick={savePage}
                  disabled={!draft.title.trim()}
                >
                  <Check size={15} /> Save page
                </button>
                {onSendToWiki && (
                  <button
                    className="button"
                    disabled={!draft.title.trim() || !draft.body.trim()}
                    title="Opens the text for you to check before players see it"
                    onClick={() => onSendToWiki(pageDraft(draft))}
                  >
                    <Send size={15} /> Send to wiki…
                  </button>
                )}
                {draft.history.length > 0 && (
                  <details>
                    <summary>Revision history ({draft.history.length})</summary>
                    {draft.history.map((r, i) => (
                      <article className="memory-thread" key={i}>
                        <small>
                          {new Date(r.date).toLocaleString()} · {r.status}
                        </small>
                        <p>{r.body}</p>
                        {r.sourceId && (
                          <small>
                            Source: {m.notes.find((n) => n.id === r.sourceId)?.title || r.sourceId}
                          </small>
                        )}
                        {r.quote && <blockquote className="source-quote">{r.quote}</blockquote>}
                        <button
                          className="text-button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              body: r.body,
                              status: r.status,
                              visibility: r.visibility,
                              sourceId: r.sourceId ?? draft.sourceId,
                              quote: r.quote ?? draft.quote,
                            })
                          }
                        >
                          <Undo2 size={14} /> Restore to editor
                        </button>
                      </article>
                    ))}
                  </details>
                )}
              </section>
            )}
          </div>
        </>
      ) : (
        <div className="content-grid">
          <section className="paper">
            <span className="eyebrow">AFTER THE GAME</span>
            <h2>Session notes</h2>
            <p className="muted">
              Paste or type what happened. Waypoint finds the people, places and promises in it for
              you to check before anything goes in your wiki.
            </p>
            <label>
              Session
              <select
                value={note.sessionId}
                onChange={(e) => setNote({ sessionId: e.target.value })}
              >
                {campaign.sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Title
              <input
                value={note.title}
                onChange={(e) => setNote({ title: e.target.value })}
                placeholder="Session recap, transcript, important conversation…"
              />
            </label>
            <label>
              What happened (your notes or a transcript)
              <MentionTextarea
                rows={12}
                value={note.text}
                maxLength={30000}
                onChange={(e) => setNote({ text: e.target.value })}
                placeholder="[00:14:32] Mara promised to bring the captain proof…"
              />
            </label>
            <div className="flow-actions">
              <label className="button">
                Import a file (.txt, .md, .vtt)
                <input
                  type="file"
                  accept=".txt,.md,.vtt,.srt"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (f.size > 120000) {
                        setMessage('Import notes smaller than 120 KB, or split by scene.');
                        return;
                      }
                      const content = await f.text();
                      if (content.length > 30000) {
                        setMessage(
                          'This source exceeds 30,000 characters. Split it by scene before importing; nothing was truncated.',
                        );
                        return;
                      }
                      setNote({ text: content, title: f.name });
                    }
                  }}
                />
              </label>
              <button
                className="button primary"
                disabled={!note.text.trim()}
                onClick={() => {
                  const id = crypto.randomUUID();
                  mutate((mem) => ({
                    ...mem,
                    notes: [
                      {
                        id,
                        sessionId: note.sessionId,
                        title: note.title.trim() || 'Session notes',
                        text: note.text,
                        date: new Date().toISOString(),
                        summary: '',
                        proposals: [],
                      },
                      ...mem.notes,
                    ],
                  }));
                  setSelected(id);
                  setNote({ title: '', text: '' });
                  setMessage(
                    'Notes saved. Use “Find what’s new” when you want Waypoint to read them.',
                  );
                }}
              >
                <FileText size={15} /> Save notes
              </button>
            </div>
            <div className="journal-list">
              {m.notes.map((n) => (
                <button
                  className={'session-list-item ' + (selected === n.id ? 'selected' : '')}
                  key={n.id}
                  onClick={() => setSelected(n.id)}
                >
                  <FileText size={18} />
                  <div>
                    <strong>{n.title}</strong>
                    <small>
                      {campaign.sessions.find((s) => s.id === n.sessionId)?.title} ·{' '}
                      {n.proposals.filter((p) => p.state === 'pending').length} to review
                    </small>
                  </div>
                </button>
              ))}
            </div>
          </section>
          <section className="paper">
            {source ? (
              <>
                <div className="section-title">
                  <h3>{source.title}</h3>
                  <button className="button" disabled={busy} onClick={() => extract(source.id)}>
                    <Sparkles size={15} />
                    {busy ? 'Working…' : 'Find what’s new'}
                  </button>
                </div>
                <details>
                  <summary>Read the full notes</summary>
                  {source.recordingId && (
                    <>
                      <p className="tiny muted">
                        Linked audio · transcript revision {source.transcriptRevision || 0}. Audio
                        stays on this computer and is not included in campaign JSON backups.
                      </p>
                      <audio
                        controls
                        preload="none"
                        style={{ width: '100%' }}
                        src={'waypoint-audio://recording/' + source.recordingId}
                      />
                    </>
                  )}
                  <button
                    className="text-button"
                    onClick={() => {
                      setNote({
                        text: source.text,
                        title: source.title + ' (corrected)',
                        sessionId: source.sessionId,
                      });
                      setMessage(
                        'Fix the copy on the left and save it as a new note. The original stays as it was.',
                      );
                    }}
                  >
                    Copy into the editor to fix
                  </button>
                  <p className="prose">{source.text}</p>
                </details>
                {source.summary && (
                  <>
                    <span className="eyebrow">AI SUMMARY · CHECK IT AGAINST YOUR NOTES</span>
                    <p className="prose">{source.summary}</p>
                  </>
                )}
                <div className="flow-actions">
                  <button className="button primary" onClick={() => onReview(source.id)}>
                    Review discoveries (
                    {source.proposals.filter((p) => p.state === 'pending').length}){' '}
                    <ArrowRight size={15} />
                  </button>
                </div>
                {source.proposals.map((p) => (
                  <article className="proposal" key={p.id}>
                    <span className="eyebrow">
                      {p.kind} · {p.state}
                    </span>
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                    {p.pageId && m.pages.some((page) => page.id === p.pageId) && (
                      <button
                        className="text-button"
                        onClick={() =>
                          onOpenHit(
                            searchCampaign(campaign, '', 'Wiki').find((h) => h.id === p.pageId)!,
                          )
                        }
                      >
                        Open saved wiki page <ArrowRight size={14} />
                      </button>
                    )}
                    {p.state === 'accepted' && !p.appliedToExisting && (
                      <button
                        className="text-button"
                        disabled={!!m.pages.find((page) => page.id === p.pageId)?.history.length}
                        onClick={() =>
                          mutate((mem) => ({
                            ...mem,
                            pages: mem.pages.filter((page) => page.id !== p.pageId),
                            notes: mem.notes.map((n) =>
                              n.id === source.id
                                ? {
                                    ...n,
                                    proposals: n.proposals.map((q) =>
                                      q.id === p.id
                                        ? { ...q, state: 'pending', pageId: undefined }
                                        : q,
                                    ),
                                  }
                                : n,
                            ),
                          }))
                        }
                      >
                        Undo page addition
                      </button>
                    )}
                    {p.state === 'dismissed' && (
                      <button
                        className="text-button"
                        onClick={() =>
                          mutate((mem) => ({
                            ...mem,
                            notes: mem.notes.map((n) =>
                              n.id === source.id
                                ? {
                                    ...n,
                                    proposals: n.proposals.map((q) =>
                                      q.id === p.id ? { ...q, state: 'pending' } : q,
                                    ),
                                  }
                                : n,
                            ),
                          }))
                        }
                      >
                        Return to review
                      </button>
                    )}
                  </article>
                ))}
              </>
            ) : (
              <div className="empty">
                <BookOpen size={30} />
                <h3>Pick a note</h3>
                <p>
                  Save your notes from the game, or pick one from the list. “Find what’s new” then
                  pulls out what to check.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
