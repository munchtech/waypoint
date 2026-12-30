import { useAIStatus } from '../components/use-ai-status';
import { useBackup } from './use-backup';
import { useSessionPrompt } from '../components/use-session-prompt';
import { type OutcomeEdit } from '../components/session-editor';
import { emptyHistory, type HistoryFilters } from '../components/campaign-history';
import { generationContext } from '../lib/ai-context';
import { proposalsFor, type AssistState } from '../lib/assistant';
import type { AssistChange, Attachment } from '../lib/generation-contract';
import { rememberItem } from '../lib/recent-items';
import { searchCampaign, type SearchHit } from '../lib/campaign-search';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  createContext,
  useContext,
} from 'react';
import { type WikiDraft } from '../lib/player-site';
import { jotDown, recordPlay, newStamp, takeBack, type Stamp } from '../lib/record-play';
import { tableCard, timeline } from '../lib/session-notes';
import { sceneNotes } from '../lib/scene-now';
import { fightKey, markOpened, playById } from '../lib/opened-plays';
import { foughtText, recordFight, wasFought } from '../lib/fought';
import { closeClock, startClock } from '../lib/session-clock';
import { leftOpen, notePress, underWay } from '../lib/left-open';
import { pauseFoundry } from '../lib/foundry-live';
import { type RuleReference } from '../lib/rules';
import PlayCard from '../components/play-card';
import {
  acceptProposal,
  emptyMemory,
  groundedProposals,
  memoryOf,
  type SessionNote,
  type WikiPage,
} from '../lib/memory';
import { type GoPlace } from '../lib/go-links';
import { missingWords, wholeBackup } from '../lib/backup';
import { SAVE_LIMIT } from '../lib/pictures';
import { appFetch } from '../lib/transport';
import {
  FileText,
  BookOpen,
  Compass,
  Sparkles,
  Users,
  ScrollText,
  Map,
  MapPin,
  CheckCircle2,
  Telescope,
  Network,
  LibraryBig,
} from 'lucide-react';
import { Campaign, Session, Branch, Card, Event, Style, uid } from '../lib/campaign';
import { scrollToId, type View, type Visit, type Packet } from './desk-shared';
import { deskPlace, justJumped, placeOf, scrollToPlace } from '../lib/scroll-place';
import { useCampaignStore } from './use-campaign-store';
import { useConflicts } from './use-conflicts';
import { usePlayPlace, useRunScreen } from './use-play';
import { useGameClock } from './use-game-clock';

// The desk controller: what the shell, the views and the dialogs share — navigation, the open dialog, drafts, and the
// actions that generate, record and import. The campaigns themselves live in the campaign store.
// The desk's tabs were renamed; a tab saved under its old name opens under the new one.
const oldTabs: Record<string, string> = {
  'Session notes': 'Notes',
  Possibilities: 'Paths',
  'At the table': 'Table log',
  'Quick help': '',
};
const deskTabName = (t: string) => (t in oldTabs ? oldTabs[t] : t);
export function useDesk() {
  const [targetHit, setTargetHit] = useState<SearchHit | null>(null);
  const setView = (next: View) => navigate(next);
  const [navigationRevision, setNavigationRevision] = useState(0);
  const [backStack, setBackStack] = useState<Visit[]>([]),
    [referenceId, setReferenceId] = useState<string | null>(null);
  const restoreScroll = useRef<number | null>(null),
    returning = useRef(false),
    workspaceSections = useRef<Record<string, View>>({});
  // A `go:` link in session notes asks for a place: a section to scroll to after navigating, or a Foresight tab to open on.
  const scrollTarget = useRef<string | null>(null),
    [foresightTab, setForesightTab] = useState<{ tab: string; n: number } | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [recordingActive, setRecordingActive] = useState(false),
    // Where the Play screen wants a running recording shown (components/session-recorder).
    [recorderSlot, setRecorderSlot] = useState<HTMLElement | null>(null);
  const [planPlay, setPlanPlay] = useState<string | null>(null);
  // Where the fight open in Combat was started from, for the way back and for recording the play that led to it.
  const [fightFrom, setFightFrom] = useState<{
    encounterId: string;
    playId?: string;
    tab?: string;
  } | null>(null);
  const [planTitle, setPlanTitle] = useState('');
  const [eventSession, setEventSession] = useState('');
  const [view, setViewState] = useState<View>('Session desk');
  const aiStatus = useAIStatus();
  const ai = aiStatus.ready;
  const [busy, setBusy] = useState('');
  // What the running generation is writing now, streamed from the desktop app ("Writing path 2: …").
  const [progress, setProgress] = useState('');
  useEffect(() => window.waypoint?.onProgress?.(setProgress), []);
  const [askQuestion, setAskQuestion] = useState('');
  const [askResult, setAskResult] = useState<Answer | null>(null);
  // Make changes: the latest proposals and the approved changes that can still be undone. Kept while the dialog is closed.
  const [assist, setAssist] = useState<AssistState | null>(null);
  const [notice, setNoticeText] = useState('');
  // What the notice can take back while it shows: something recorded, or a step that knows its own way back. It stays
  // longer then, and waits while the pointer or the keyboard is on it.
  const [undo, setUndo] = useState<Stamp | { back: () => void } | null>(null),
    [noticeHeld, setNoticeHeld] = useState(false);
  const setNotice = useCallback((text: string) => {
    setNoticeText(text);
    setUndo(null);
    setNoticeHeld(false);
  }, []);
  function offerUndo(text: string, what: Stamp | { back: () => void }) {
    setNoticeText(text);
    setUndo(what);
    setNoticeHeld(false);
  }
  const [error, setError] = useState('');
  const {
    campaigns,
    setCampaigns,
    active,
    setActive,
    sessionId,
    setSessionId,
    ready,
    loadFailed,
    campaign,
    session,
    saving,
    autoSaved,
    saveAnnouncement,
    update,
    updateSession,
    openInstead,
    addCopies,
  } = useCampaignStore(setError);
  const [modal, setModal] = useState('');
  const backup = useBackup();
  // What was just added that may clash with something later. Its dialog shows that, or everything that stands (from Prep).
  const clashes = useConflicts(campaign, ready),
    { seen } = clashes,
    [clashAll, setClashAll] = useState(false);
  // Where it goes when it closes: Wrap up, when it was opened from there.
  const [clashFrom, setClashFrom] = useState('');
  function openClashes(all = false) {
    setClashAll(all);
    setClashFrom(modal === 'wrap' ? 'wrap' : '');
    setModal('clash');
  }
  // What was new has been looked at once the dialog closes.
  useEffect(() => {
    if (modal === 'clash') return seen;
  }, [modal, seen]);
  // Which tab the Ask dialog opens on: a question, or Make changes (the setup checklist opens it there).
  const [askMode, setAskMode] = useState<'ask' | 'assist'>('ask');
  // '' while the DM is elsewhere in Waypoint, 'open' with the Play screen up only to look at, and 'live' once the game
  // runs: its clock, and Foundry for the players.
  const [game, setGame] = useState<'' | 'open' | 'live'>(''),
    live = game === 'live';
  const [runScreen, setRunScreen] = useRunScreen(),
    // The Play screen has the whole window while it shows.
    playing = !!game && view === 'Session desk' && runScreen === 'play',
    play = usePlayPlace(session.id);
  useGameClock(campaigns, campaign, session.id, live, ready);
  const [seedPage, setSeedPage] = useState<WikiPage | null>(null);
  const [wikiSeed, setWikiSeed] = useState<WikiDraft | null>(null);
  const clearWikiSeed = useCallback(() => setWikiSeed(null), []);
  const [ripplePlay, setRipplePlay] = useState<{ play: Branch; sessionId: string } | null>(null);
  useEffect(() => {
    document.querySelector('.sidebar .navitem.active')?.scrollIntoView({ block: 'nearest' });
  }, [view]);
  const [tab, setTabState] = useState(() => {
    try {
      return deskTabName(localStorage.getItem('waypoint-desk-tab') || '');
    } catch {
      return '';
    }
  });
  // Quick help lives in the desk's side panel, open or folded, whichever tab is showing.
  const [helpOpen, setHelpOpen] = useState(false);
  // The desk remembers the tab you last used (per computer); with none saved, a session that has a guide opens on its notes.
  const setTab = (t: string) => {
    if (t === 'Quick help') return setHelpOpen(true);
    // Beside the desk's tabs Quick help has a place of its own; on the Play screen whatever opens takes its place.
    if (playing) setHelpOpen(false);
    const name = deskTabName(t);
    setTabState(name);
    try {
      localStorage.setItem('waypoint-desk-tab', name);
    } catch {}
  };
  // Something for the Play screen to show.
  const planned = !!session.plan.trim() || session.branches.length > 0;
  // Waypoint opens where the game was left: a session under way comes up on the Play screen, with nothing running yet.
  const [launched, setLaunched] = useState(false);
  if (ready && !launched) {
    setLaunched(true);
    if (runScreen === 'play' && planned && campaign.id !== 'demo' && underWay(campaign, session)) {
      setGame('open');
      setTabState('Notes');
    }
  }
  // While nothing runs, going anywhere else closes it.
  if (game === 'open' && view !== 'Session desk') setGame('');
  const [expanded, setExpanded] = useState<string | null>('b1');
  const [draft, setDraft] = useState('');
  const [outcome, setOutcome] = useState('');
  const [outcomeStyle, setOutcomeStyle] = useState<Style>('Roleplay');
  const [rating, setRating] = useState<Event['enjoyment']>('Neutral');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [editingEvent, setEditingEvent] = useState('');
  // Where the outcome editor goes when it closes: the wrap-up, when it was opened from there.
  const [outcomeFrom, setOutcomeFrom] = useState('');
  const [newName, setNewName] = useState('');
  const [newPremise, setNewPremise] = useState('');
  const [newParty, setNewParty] = useState('Four adventurers, level 3');
  const [newTone, setNewTone] = useState('Mysterious & atmospheric');
  const [newBounds, setNewBounds] = useState('');
  const [cardResult, setCardResult] = useState<Card | null>(null);
  const [historyFilters, setHistoryFilters] = useState<HistoryFilters>({ ...emptyHistory });
  const [historyReturn, setHistoryReturn] = useState(false);
  const [historyFor, setHistoryFor] = useState(active);
  if (historyFor !== active) {
    setHistoryFor(active);
    setHistoryFilters({ ...emptyHistory });
    setHistoryReturn(false);
    setBackStack([]);
    setReferenceId(null);
    setTargetHit(null);
  }
  const [twist, setTwist] = useState('Subtle');
  const fileRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const requestLock = useRef(false);
  // A campaign as it is by now, for a reply that was asked for a while ago.
  const newest = useRef(campaigns);
  useEffect(() => {
    newest.current = campaigns;
  });
  const asItIs = (c: Campaign) => newest.current.find((x) => x.id === c.id) || c;
  const deskScroll = useEffectEvent(() => placeOf(deskPlace(campaign.id, session.id, deskTab)));
  useEffect(() => {
    const kept = returning.current ? deskScroll() : 0,
      top = restoreScroll.current ?? kept ?? 0,
      target = scrollTarget.current;
    returning.current = false;
    restoreScroll.current = null;
    scrollTarget.current = null;
    requestAnimationFrame(() => {
      if (target) {
        scrollToId(target);
        return;
      }
      if (!justJumped()) scrollToPlace(top);
      document.querySelector('main')?.focus({ preventScroll: true });
    });
  }, [navigationRevision, campaign.id]);
  const pinnedCard = campaign.cards.find((card) => card.id === session.pinnedCardId);
  const sessionPrompt = useSessionPrompt(campaign.id, session.id);
  // A prompt written from elsewhere (a rule, a coach tip) opens Quick help so the DM sees it.
  const promptDraft = {
    ...sessionPrompt,
    replace: (...args: Parameters<typeof sessionPrompt.replace>) => {
      sessionPrompt.replace(...args);
      setHelpOpen(true);
    },
  };
  const { quick, kind, setQuick, setKind } = promptDraft;
  useEffect(() => {
    const timer = setTimeout(() => {
      void import('./views/play-screen');
      void import('./wrap-up');
      void import('../components/rules-library');
      void import('../components/campaign-hub');
      void import('../components/player-handouts');
      void import('../components/book-text-render');
      void import('../components/recap-review');
      void import('../components/ai-settings');
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!notice || noticeHeld) return;
    const t = setTimeout(() => setNotice(''), undo ? 10000 : 4000);
    return () => clearTimeout(t);
  }, [notice, undo, noticeHeld, setNotice]);
  function closeDialog() {
    if (modalRef.current?.querySelector('[data-unsaved-draft="true"]')) {
      setNotice(
        'Draft storage is unavailable. Save, retry draft storage, or explicitly discard your edits.',
      );
      return;
    }
    setModal(modal === 'outcome' ? outcomeFrom : modal === 'clash' ? clashFrom : '');
  }
  const escape = useEffectEvent(() => closeDialog());
  useEffect(() => {
    if (!modal) return;
    const old = document.activeElement as HTMLElement;
    const el = modalRef.current;
    let tries = 0,
      waiting = 0;
    const land = () => {
      const fields = [
        ...(el?.querySelectorAll<HTMLElement>(
          '[data-autofocus],input:not([type=hidden]):not([disabled]),textarea:not([disabled]),select:not([disabled])',
        ) || []),
      ].filter((n) => n.getClientRects().length);
      // A field marked data-autofocus wins over the first field in the dialog.
      (
        fields.find((n) => n.hasAttribute('data-autofocus')) ||
        fields[0] ||
        el?.querySelector<HTMLElement>('button:not(.modal-close):not([disabled])') ||
        el?.querySelector<HTMLElement>('.modal-close')
      )?.focus();
      // A dialog still loading its content lands again once that is there.
      if (el?.querySelector('.view-loading') && tries++ < 40) waiting = window.setTimeout(land, 50);
    };
    waiting = window.setTimeout(land, 20);
    const fn = (e: KeyboardEvent) => {
      // Only this closes: not a page of the game it lies over, nor this when a page is open over it.
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        escape();
      }
      if (e.key === 'Tab') {
        const nodes = el?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),input,textarea,select,[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', fn);
    return () => {
      clearTimeout(waiting);
      document.removeEventListener('keydown', fn);
      old?.focus();
    };
  }, [modal]);
  async function generate<T = Packet>(
    mode: string,
    prompt: string,
    extra: Record<string, unknown> = {},
    options: { attachment?: Attachment; context?: Record<string, unknown>; kind?: string } = {},
  ): Promise<T | null> {
    if (requestLock.current) return null;
    requestLock.current = true;
    setBusy(mode);
    setProgress('');
    setError('');
    try {
      if (!(await aiStatus.refresh())) {
        setError(
          'This action uses Claude. Add your Anthropic API key below. Your draft is still here.',
        );
        setModal('data');
        return null;
      }
      const r = await appFetch('/api/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          prompt,
          kind: options.kind || kind,
          context:
            options.context ||
            (mode === 'campaign'
              ? extra
              : generationContext(campaign, session, mode, prompt, extra)),
          attachment: options.attachment,
        }),
      });
      const data = (await r.json()) as T & { error?: string };
      if (!r.ok) throw new Error(data.error || 'Generation failed. Please try again.');
      return data as T;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect. Try again.');
      return null;
    } finally {
      setBusy('');
      setProgress('');
      requestLock.current = false;
    }
  }
  // Ask the campaign: a plain answer from the wiki, the chronicle and the sessions, naming the pages it used.
  async function ask() {
    const question = askQuestion.trim();
    if (!question) return;
    const answer = await generate<Omit<Answer, 'question'>>('ask', question);
    if (answer) setAskResult({ question, answer: answer.answer, pages: answer.pages || [] });
  }
  // Make changes: Claude proposes wiki changes from the request and an optional attachment; none is applied until the
  // DM approves it. Proposals are matched to the wiki as it was when the request was sent.
  async function proposeChanges(request: string, attachment?: Attachment) {
    const context = generationContext(
      campaign,
      session,
      'assist',
      request,
      {},
      attachment?.mediaType === 'text/plain' ? attachment.data : '',
    );
    const sent = new Set(
      (context.wiki as { id: string; truncated?: boolean }[])
        .filter((p) => !p.truncated)
        .map((p) => p.id),
    );
    const reply = await generate<{ reply: string; changes: AssistChange[] }>(
      'assist',
      request,
      {},
      { attachment, context },
    );
    if (!reply) return;
    const { proposals, left } = proposalsFor(reply.changes, memoryOf(campaign).pages, uid, sent);
    setAssist((old) => ({
      campaignId: campaign.id,
      request,
      reply: reply.reply,
      proposals,
      left,
      undo: old?.campaignId === campaign.id ? old.undo : [],
    }));
  }
  // One more path for the current session, different from the ones already there; the others are kept.
  async function addPath() {
    const p = await generate('path', session.plan);
    if (p?.branches[0]) {
      const path = { ...p.branches[0], id: uid(), origin: 'ai' as const };
      updateSession((s) => ({ ...s, branches: [...s.branches, path] }));
      setExpanded(path.id);
      setNotice('Path added: ' + path.title + '. Nothing is canon until you record it.');
    }
  }
  async function prepare() {
    const p = await generate('prepare', session.plan);
    if (p) {
      updateSession((s) => ({
        ...s,
        summary: p.summary,
        branches: [
          ...s.branches.filter((b) => b.origin === 'playbook'),
          ...p.branches.map((b) => ({ ...b, id: uid(), origin: 'ai' as const })),
        ],
        source: 'AI prepared',
      }));
      setExpanded(null);
      setNotice('Possibilities are ready. Nothing is canon until you record it.');
    }
  }
  // `scene` is the scene the DM chose to write for; its notes from the plan go with the request.
  async function improvise(scene = '') {
    if (!quick.trim()) return;
    const notes = scene ? sceneNotes(session.plan, scene) : '';
    const p = await generate('improvise', quick, {
      requestedKind: kind,
      twistIntensity: campaign.twist,
      ...(scene ? { currentScene: { title: scene, notes } } : {}),
    });
    if (p) {
      const card = { ...p.cards[0], id: uid(), source: 'AI generated' };
      setCardResult(card);
      update((c) => ({ ...c, cards: [card, ...c.cards] }));
      setModal('card');
      setNotice('Saved to your material library.');
    }
  }
  async function nextSession() {
    const p = await generate(
      'next',
      'Create the next session, following what actually happened and what the party enjoyed.',
    );
    if (p) {
      const s: Session = {
        id: uid(),
        title: p.title,
        plan: p.plan,
        summary: p.summary,
        branches: p.branches.map((b) => ({ ...b, id: uid() })),
        source: 'AI prepared',
        done: false,
      };
      update((c) => ({ ...c, sessions: [...c.sessions, s] }));
      setSessionId(s.id);
      setView('Session desk');
      setTab('Paths');
      setNotice('Next session drafted from your campaign history.');
    }
  }
  async function createCampaign() {
    if (!newPremise.trim() || !newName.trim()) return;
    const p = await generate('campaign', newPremise, {
      name: newName,
      party: newParty,
      tone: newTone,
      boundaries: newBounds,
      twist,
    });
    if (p) {
      const s: Session = {
        id: uid(),
        title: p.title,
        plan: p.plan,
        summary: p.summary,
        branches: p.branches.map((b) => ({ ...b, id: uid() })),
        source: 'AI prepared',
        done: false,
      };
      // The outline goes in the Session journal, where the wiki pages drawn from it quote their source.
      const outline = ['Story arc', p.arc, s.title, p.plan].filter((t) => t.trim()).join('\n\n');
      const note: SessionNote = {
        id: uid(),
        sessionId: s.id,
        title: 'Campaign outline',
        text: outline,
        date: new Date().toISOString(),
        summary: '',
        proposals: [],
      };
      const c: Campaign = {
        memory: { ...emptyMemory(), notes: [note] },
        id: uid(),
        name: newName,
        premise: newPremise,
        party: newParty,
        tone: newTone,
        boundaries: newBounds,
        twist,
        arc: p.arc,
        preferences: { Roleplay: 3, Exploration: 3, Combat: 3, Mischief: 3 },
        events: [],
        cards: [],
        sessions: [s],
      };
      setCampaigns((cs) => [...cs, c]);
      setActive(c.id);
      setSessionId(s.id);
      setModal('');
      setView('Session desk');
      setNotice(
        'Your campaign and first session are ready. Filling in the World wiki from the outline…',
      );
      await seedWiki(c, s, note);
    }
  }
  // A campaign Claude drafted starts with a wiki: the people, places and threads its outline names, each quoted from the
  // outline note and kept Planned and DM only, since nothing has been played yet.
  async function seedWiki(c: Campaign, s: Session, note: SessionNote) {
    const extra = { sourceNoteId: note.id };
    const r = await generate('memory', note.text, extra, {
      context: generationContext(c, s, 'memory', note.text, extra),
    });
    const found = r ? groundedProposals(r.cards, note.text) : [];
    if (r)
      setCampaigns((cs) =>
        cs.map((x) => {
          if (x.id !== c.id) return x;
          let m = memoryOf(x);
          m = {
            ...m,
            notes: m.notes.map((n) =>
              n.id === note.id ? { ...n, summary: r.summary, proposals: found } : n,
            ),
          };
          for (const f of found) m = acceptProposal(m, note.id, f.id, 'Planned', 'DM only');
          return { ...x, memory: m };
        }),
      );
    setNotice(
      found.length
        ? `Your campaign is ready, with ${found.length} World wiki ${found.length === 1 ? 'page' : 'pages'} drawn from its outline. They stay Planned and DM only until you play them.`
        : 'Your campaign and first session are ready. The outline is in the Session journal; press Find what’s new there to fill in the wiki.',
    );
  }
  function manualCampaign() {
    if (!newName.trim() || !newPremise.trim()) return;
    const s: Session = {
      id: uid(),
      title: 'Session 1',
      plan: '',
      summary: '',
      branches: [],
      source: 'DM written',
      done: false,
    };
    const c: Campaign = {
      id: uid(),
      name: newName.trim(),
      premise: newPremise,
      party: newParty,
      tone: newTone,
      boundaries: newBounds,
      twist,
      arc: '',
      preferences: { Roleplay: 3, Exploration: 3, Combat: 3, Mischief: 3 },
      events: [],
      cards: [],
      sessions: [s],
    };
    setCampaigns((cs) => [...cs, c]);
    setActive(c.id);
    setSessionId(s.id);
    setView('Session desk');
    setModal('');
    setNotice(
      c.name + ' is ready. The checklist on the Session desk walks you through setting it up.',
    );
  }
  // The world changes already made for the outcome being written, so one Undo takes back both.
  const made = useRef<Stamp | null>(null);
  // Opens the outcome editor on a recorded outcome (one with an id), or on the start of a new one.
  function openOutcome(o: Partial<Event> & Pick<Event, 'text'>, stamp: Stamp | null = null) {
    made.current = stamp;
    setEditingEvent(o.id || '');
    setEventSession(o.sessionId || session.id);
    setSelectedBranch(o.branchId || '');
    setOutcome(o.text);
    setOutcomeStyle(o.style || 'Roleplay');
    setRating(o.enjoyment || 'Neutral');
    setOutcomeFrom(modal === 'wrap' ? 'wrap' : '');
    setModal('outcome');
  }
  const closeOutcome = () => setModal(outcomeFrom);
  function record(branch?: Branch, sid?: string, stamp?: Stamp) {
    openOutcome(
      {
        text: branch ? `${branch.title}.` : '',
        style: branch?.style,
        sessionId: sid,
        branchId: branch?.id,
      },
      stamp,
    );
  }
  // A prepared play with tracked effects or later consequences opens the ripple review first; others go straight to the outcome editor.
  const deskTab = tab || (session.plan.includes('## Running this session') ? 'Notes' : 'Paths'),
    deskCard = tableCard(session.plan);
  // A play a session plan links to (`play:<id>`) opens in place in the notes, under the link that was clicked. The book's
  // short plan and the guide are separate texts, so each has its own links.
  const playLinks = (part: string) => ({
    open: planPlay?.startsWith(part) ? planPlay.slice(part.length) : null,
    toggle: (link: string) => setPlanPlay((p) => (p === part + link ? null : part + link)),
    render: (id: string) => {
      const play = playById(
        [...session.branches, ...(memoryOf(campaign).playbook?.anytime || [])],
        id,
      );
      return play ? (
        <PlayCard
          play={play}
          pb={memoryOf(campaign).playbook}
          open
          recorded={campaign.events.some((e) => e.branchId === play.id)}
          onToggle={() => setPlanPlay(null)}
          onPlayed={(p) => played(p as Branch)}
          onQuick={(p) => quickRecord(p as Branch)}
        />
      ) : (
        <span className="tiny muted"> (This play isn’t in this campaign.)</span>
      );
    },
  });
  const planPlays = playLinks('guide:'),
    bookPlays = playLinks('book:');
  // Records a play in one click: its world changes, as the ripple dialog would apply them, and a chronicle line (enjoyment Neutral).
  // `text` is that line where the DM pressed something more exact than the card.
  function quickRecord(play: Branch, sid?: string, text?: string) {
    const stamp = newStamp();
    update((c) => recordPlay(c, play, sid || session.id, stamp, text));
    offerUndo('Recorded: ' + (text || play.title).replace(/\.$/, '') + '.', stamp);
  }
  // Records one line about something no card covers.
  function jot(text: string, style?: Style) {
    const stamp = newStamp();
    update((c) => jotDown(c, text, session.id, stamp, style));
    offerUndo('Recorded: ' + text.replace(/\.$/, '') + '.', stamp);
  }
  // Takes back what the notice says was just recorded, and nothing else.
  function undoLast() {
    if (!undo) return;
    if ('back' in undo) {
      undo.back();
      setNotice('Taken back.');
      return;
    }
    const { kept } = takeBack(campaign, undo);
    update((c) => takeBack(c, undo).campaign);
    setNotice(
      'Taken back.' +
        (kept.length ? ' ' + kept.join(' and ') + ' changed again since, so that stays.' : ''),
    );
  }
  function played(play: Branch, sid?: string) {
    const pb = memoryOf(campaign).playbook;
    if (pb && (play.effects?.length || play.standing?.length || play.later)) {
      setRipplePlay({ play, sessionId: sid || session.id });
      setModal('ripple');
    } else record(play, sid);
  }
  function pinRule(ref: RuleReference) {
    updateSession((s) => ({
      ...s,
      ruleReferences: [...(s.ruleReferences || []).filter((r) => r.id !== ref.id), ref].slice(-6),
    }));
  }
  function saveOutcome(value: OutcomeEdit) {
    const stamp = made.current || newStamp();
    made.current = null;
    update((c) => ({
      ...c,
      events: editingEvent
        ? c.events.map((e) => (e.id === editingEvent ? { ...e, ...value } : e))
        : [...c.events, { ...value, id: stamp.event, date: new Date().toISOString() }],
    }));
    closeOutcome();
    if (editingEvent) setNotice('Campaign history updated.');
    else offerUndo('Recorded. Future sessions will use this outcome.', stamp);
  }
  // The Play screen, to look at: the clock, the scene and Foundry wait until the DM starts the game there.
  function openPlayScreen() {
    setView('Session desk');
    if (live) return;
    setGame('open');
    setTab('Notes');
    setHelpOpen(false);
  }
  // Where Run leads: the Play screen, or the desk for a night that is over or has nothing planned, and for a DM who kept
  // the Run screen.
  function openRun() {
    if (runScreen === 'play' && planned && !session.done) openPlayScreen();
    else setView('Session desk');
  }
  // The game starts, or goes on after the DM looked at something else: its clock, and the players in Foundry. `said` is
  // off for a button that has something of its own to say.
  function startGame(said = true) {
    setView('Session desk');
    setGame('live');
    if (timeline(session.plan).length) startClock(session.id);
    notePress(campaign, session.id, Date.now(), true);
    // The desk keeps the tab last used, often the last session's Table log: the game starts on its notes.
    if (session.plan.trim() || runScreen === 'play') setTab('Notes');
    setHelpOpen((open) => open && runScreen !== 'play');
    void pauseFoundry(campaign, false).then(
      (paused) => paused === false && said && setNotice('Foundry is unpaused for the players.'),
      (e: unknown) =>
        setNotice(
          'Foundry is still paused: ' + (e instanceof Error ? e.message : 'it did not answer.'),
        ),
    );
  }
  function leaveGame() {
    setGame('');
    closeClock(session.id);
  }
  // A night left open ends where it stopped, not when it is wrapped up.
  function wrapUp() {
    const left = leftOpen(campaign, session);
    if (left) closeClock(session.id, left.at);
    setModal('wrap');
  }
  // The same session goes on after all: its clock leaves out the hours between.
  function carryOn(at: number) {
    closeClock(session.id, at);
    if (!live) return;
    startClock(session.id);
    notePress(campaign, session.id, Date.now(), true);
  }
  function exportData() {
    const blob = new Blob([JSON.stringify({ version: 2, campaigns, active, sessionId }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'waypoint-campaigns.json';
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Campaign backup downloaded.');
  }
  async function importData(file?: File) {
    if (!file) return;
    try {
      if (file.size > SAVE_LIMIT)
        throw new Error('Please use a backup smaller than ' + SAVE_LIMIT / 1e6 + ' MB.');
      const { document, missing } = await wholeBackup(file);
      addCopies(document as { campaigns?: unknown }, 'imported');
      setNotice('Backup imported as separate campaigns.' + missingWords(missing));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }
  function coachPrompt(prompt: string) {
    setView('Session desk');
    setTab('Quick help');
    promptDraft.replace(prompt.slice(0, 10000), 'DM response');
    setNotice('Add what the players said, then generate your response.');
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById('quick-prompt');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.focus();
      }),
    );
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !modal) {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [modal]);
  function navigate(next: View, hit: SearchHit | null = null) {
    if (next !== 'Foresight') setForesightTab(null);
    if (next === view && hit?.id === targetHit?.id && hit?.kind === targetHit?.kind) return;
    setBackStack((stack) =>
      [
        ...stack,
        {
          campaignId: campaign.id,
          view,
          hit: targetHit,
          sessionId: session.id,
          tab: deskTab,
          expanded,
          scroll: window.scrollY,
        },
      ].slice(-40),
    );
    // Going back to the desk from the sidebar returns to the place you left on it.
    returning.current = next === 'Session desk' && !hit;
    setNavigationRevision((value) => value + 1);
    setTargetHit(hit);
    setViewState(next);
  }
  function goBack() {
    setForesightTab(null);
    const previous = backStack[backStack.length - 1];
    if (!previous || previous.campaignId !== campaign.id) return;
    setBackStack((stack) => stack.slice(0, -1));
    restoreScroll.current = previous.scroll;
    setNavigationRevision((value) => value + 1);
    setViewState(previous.view);
    setTargetHit(
      previous.hit
        ? searchCampaign(campaign, '', previous.hit.kind).find(
            (hit) => hit.id === previous.hit!.id,
          ) || null
        : null,
    );
    setSessionId(
      campaign.sessions.some((s) => s.id === previous.sessionId) ? previous.sessionId : session.id,
    );
    setTab(previous.tab);
    setExpanded(previous.expanded);
  }
  function showReference(id: string) {
    if (!id.startsWith('creature:')) rememberItem(campaign.id, { kind: 'Wiki', id });
    setReferenceId(id);
  }
  function goTo(place: GoPlace) {
    if (place === 'world-state') {
      setForesightTab({ tab: 'World state', n: Date.now() });
      navigate('Foresight');
      return;
    }
    if (view === 'Party & preferences') {
      scrollToId(place);
      return;
    }
    scrollTarget.current = place;
    navigate('Party & preferences');
  }
  function toggleReference(id: string) {
    update((c) => {
      const memory = memoryOf(c);
      return {
        ...c,
        memory: {
          ...memory,
          pins: memory.pins?.includes(id)
            ? memory.pins.filter((value) => value !== id)
            : [...(memory.pins || []), id],
        },
      };
    });
  }
  function openHit(hit: SearchHit) {
    rememberItem(campaign.id, hit);
    navigate('Campaign hub', hit);
  }
  // A search match in another campaign: switch to that campaign and open the match in its hub.
  function openElsewhere(campaignId: string, kind: SearchHit['kind'], id: string) {
    const target = campaigns.find((c) => c.id === campaignId),
      hit = target && searchCampaign(target, '', kind).find((h) => h.id === id);
    if (!target || !hit || busy || recordingActive) return;
    setActive(target.id);
    setSessionId(hit.sessionId || '');
    setExpanded(null);
    rememberItem(target.id, hit);
    navigate('Campaign hub', hit);
  }
  function openWorkspace(hit: SearchHit) {
    rememberItem(campaign.id, hit);
    if (hit.kind === 'Material') {
      setCardResult(campaign.cards.find((c) => c.id === hit.id) || null);
      setModal('card');
      return;
    }
    const destinations: Partial<Record<SearchHit['kind'], View>> = {
      Wiki: 'World wiki',
      Journal: 'Session journal',
      Handout: 'Player handouts',
      Map: 'Maps',
      Character: 'Party & preferences',
      Rule: 'Rules library',
    };
    navigate(destinations[hit.kind] || 'Session desk', hit);
    if (hit.sessionId) setSessionId(hit.sessionId);
    if (['Play', 'Event', 'Session', 'Creature', 'Encounter'].includes(hit.kind)) {
      setTab(
        ['Creature', 'Encounter'].includes(hit.kind)
          ? 'Combat'
          : hit.kind === 'Play'
            ? 'Paths'
            : hit.kind === 'Event'
              ? 'Table log'
              : 'Notes',
      );
      if (hit.kind === 'Play') setExpanded(hit.id);
    }
  }
  // A fight named in the notes or on a play's card opens in the Combat tab, ready to run.
  function openFight(encounterId: string, playId?: string) {
    const enc = memoryOf(campaign).playbook?.encounters.find((e) => e.id === encounterId);
    if (!enc) {
      setNotice('That fight isn’t in this campaign.');
      return;
    }
    if (live) markOpened(session.id, fightKey(encounterId));
    setFightFrom({
      encounterId,
      playId,
      tab: view === 'Session desk' && deskTab !== 'Combat' ? deskTab : undefined,
    });
    openWorkspace({
      id: enc.id,
      kind: 'Encounter',
      title: enc.title,
      body: '',
      status: '',
      date: '',
      score: 0,
      sessionId: enc.sessionId,
    });
  }
  // A fight goes into the record once a night: as it starts in Foundry, or when the DM says it happened.
  function fought(encounterId: string) {
    const fight = memoryOf(campaign).playbook?.encounters.find((e) => e.id === encounterId);
    if (!fight || wasFought(campaign, session.id, fight)) return;
    const stamp = newStamp();
    update((c) => recordFight(c, session.id, fight, stamp));
    offerUndo('Recorded: ' + foughtText(fight.title), stamp);
  }
  // One started from Foundry's side. Before the game runs it may only be a try, so Wrap up asks about it.
  function foughtThere(encounterId: string) {
    if (live) fought(encounterId);
    else markOpened(session.id, fightKey(encounterId));
  }
  const nav: [View, typeof BookOpen][] = [
    ['Session desk', BookOpen],
    ['Foresight', Telescope],
    ['Next session', Compass],
    ['Saved material', Sparkles],
    ['Rules library', BookOpen],
    ['Campaign hub', Compass],
    ['Relationship web', Network],
    ['Campaign', Map],
    ['World wiki', BookOpen],
    ['Maps', MapPin],
    ['Party & preferences', Users],
    ['Session journal', FileText],
    ['Chronicle', ScrollText],
    ['Player site', FileText],
    ['Player handouts', FileText],
    ['Discoveries', CheckCircle2],
  ];
  const areas: { label: string; icon: typeof BookOpen; views: { view: View; label: string }[] }[] =
    [
      {
        label: 'Session',
        icon: BookOpen,
        views: [
          { view: 'Session desk', label: 'Run' },
          { view: 'Foresight', label: 'Prep' },
          { view: 'Next session', label: 'Next' },
        ],
      },
      {
        label: 'Campaign',
        icon: Compass,
        views: [
          { view: 'Campaign hub', label: 'Read & explore' },
          { view: 'World wiki', label: 'Wiki editor' },
          { view: 'Relationship web', label: 'Connections' },
          { view: 'Maps', label: 'Maps' },
          { view: 'Campaign', label: 'Outline & sessions' },
          { view: 'Party & preferences', label: 'Party & preferences' },
        ],
      },
      {
        label: 'Journal',
        icon: ScrollText,
        views: [
          { view: 'Session journal', label: 'Notes & recordings' },
          { view: 'Discoveries', label: 'Review discoveries' },
          { view: 'Chronicle', label: 'Campaign history' },
        ],
      },
      {
        label: 'Library',
        icon: LibraryBig,
        views: [
          { view: 'Rules library', label: 'Rules' },
          { view: 'Saved material', label: 'Saved ideas' },
        ],
      },
      {
        label: 'Players',
        icon: Users,
        views: [
          { view: 'Player site', label: 'Player site' },
          { view: 'Player handouts', label: 'Handouts & display' },
        ],
      },
    ];
  const area = areas.find((a) => a.views.some((v) => v.view === view))!;
  const pageLabel = area.views.find((v) => v.view === view)!.label;
  useEffect(() => {
    workspaceSections.current[campaign.id + ':' + area.label] = view;
  }, [campaign.id, area.label, view]);
  const memory = memoryOf(campaign),
    reviewCount = memory.notes.reduce(
      (n, note) => n + note.proposals.filter((p) => p.state === 'pending').length,
      0,
    );
  return {
    targetHit,
    setTargetHit,
    setView,
    navigationRevision,
    setNavigationRevision,
    backStack,
    setBackStack,
    referenceId,
    setReferenceId,
    restoreScroll,
    workspaceSections,
    scrollTarget,
    foresightTab,
    setForesightTab,
    commandOpen,
    setCommandOpen,
    recordingActive,
    recorderSlot,
    setRecorderSlot,
    setRecordingActive,
    planPlay,
    setPlanPlay,
    planTitle,
    setPlanTitle,
    eventSession,
    view,
    setViewState,
    aiStatus,
    ai,
    backup,
    busy,
    setBusy,
    progress,
    askQuestion,
    setAskQuestion,
    askResult,
    setAskResult,
    ask,
    assist,
    setAssist,
    proposeChanges,
    addPath,
    notice,
    setNotice,
    setNoticeHeld,
    offerUndo,
    undo,
    undoLast,
    error,
    setError,
    campaigns,
    setCampaigns,
    active,
    setActive,
    sessionId,
    setSessionId,
    ready,
    loadFailed,
    campaign,
    session,
    saving,
    autoSaved,
    saveAnnouncement,
    update,
    updateSession,
    openInstead,
    addCopies,
    modal,
    setModal,
    clashes,
    clashAll,
    openClashes,
    askMode,
    setAskMode,
    live,
    setGame,
    runScreen,
    setRunScreen,
    playing,
    play,
    openPlayScreen,
    openRun,
    startGame,
    leaveGame,
    wrapUp,
    carryOn,
    seedPage,
    setSeedPage,
    wikiSeed,
    setWikiSeed,
    clearWikiSeed,
    ripplePlay,
    setRipplePlay,
    tab,
    setTabState,
    setTab,
    helpOpen,
    setHelpOpen,
    expanded,
    setExpanded,
    draft,
    setDraft,
    outcome,
    outcomeStyle,
    rating,
    selectedBranch,
    editingEvent,
    setEditingEvent,
    newName,
    setNewName,
    newPremise,
    setNewPremise,
    newParty,
    setNewParty,
    newTone,
    setNewTone,
    newBounds,
    setNewBounds,
    cardResult,
    setCardResult,
    historyFilters,
    setHistoryFilters,
    historyReturn,
    setHistoryReturn,
    historyFor,
    setHistoryFor,
    twist,
    setTwist,
    fileRef,
    modalRef,
    requestLock,
    pinnedCard,
    promptDraft,
    quick,
    kind,
    setQuick,
    setKind,
    closeDialog,
    generate,
    prepare,
    improvise,
    nextSession,
    createCampaign,
    manualCampaign,
    record,
    deskTab,
    deskCard,
    planPlays,
    bookPlays,
    fightFrom,
    fought,
    foughtThere,
    asItIs,
    openFight,
    quickRecord,
    jot,
    played,
    pinRule,
    openOutcome,
    closeOutcome,
    saveOutcome,
    exportData,
    importData,
    coachPrompt,
    navigate,
    goBack,
    showReference,
    goTo,
    toggleReference,
    openHit,
    openElsewhere,
    openWorkspace,
    nav,
    areas,
    area,
    pageLabel,
    memory,
    reviewCount,
  };
}
type Answer = { question: string; answer: string; pages: { id: string; title: string }[] };
type Desk = ReturnType<typeof useDesk>;
export const DeskContext = createContext<Desk | null>(null);
// Views and dialogs read the desk from here; the shell provides it.
export function useDeskContext() {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error('useDeskContext needs the desk shell above it.');
  return desk;
}
