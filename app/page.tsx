import QuickNavigation from '../components/quick-navigation';
import { dayWords } from '../lib/backup';
import { markOpened } from '../lib/opened-plays';
import { CampaignLinks } from '../components/campaign-links';
import ReferencePanel from '../components/reference-panel';
import OpenRecovery from '../components/open-recovery';
import { lazy, Suspense, useMemo } from 'react';
import SessionRecorder from '../components/session-recorder';
import { guideSections } from '../lib/session-notes';
import { jumpToHeading } from '../lib/plan-jump';
import { sceneTitled, sessionScenes } from '../lib/scene-now';
import { sessionLabel } from '../lib/campaign';
import {
  ArrowLeft,
  Search,
  Compass,
  Sparkles,
  ScrollText,
  ChevronRight,
  Plus,
  Play,
  Check,
  Feather,
  Settings2,
  X,
  CheckCircle2,
  MessageCircleQuestion,
  SunMoon,
  RefreshCw,
  Dices,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import { useDesk, DeskContext } from './use-desk';
import { roomOf } from './use-play';
import { SessionDeskView } from './views/session-desk';
import { CampaignOutlineView } from './views/campaign-outline';
import { PartyView } from './views/party-preferences';
import {
  DiscoveriesView,
  ChronicleView,
  RulesView,
  SavedMaterialView,
  MemoryView,
  ForesightView,
  HubView,
  WebView,
  PlayerSiteView,
  HandoutsView,
  MapsView,
} from './views/workspace-views';
import { DialogBody } from './desk-dialogs';
import SessionGuide from './session-guide';
import { useTheme, themeLabel } from '../components/use-theme';
import { useUpdate } from '../components/use-update';
import { FoundryGameLink, FoundryKeeper, FoundryStatusButton } from '../components/foundry-live';
const PlayScreen = lazy(() => import('./views/play-screen'));

// The session desk's tabs, as Ctrl K lists them.
// [what Ctrl K shows, the desk tab it opens, what it holds]
const deskTabs = [
  ['Session notes', 'Notes', 'The plan for this session, scene by scene'],
  ['Paths', 'Paths', 'The paths the players might take'],
  ['Combat', 'Combat', 'This session’s fights, round by round, with stat blocks'],
  ['Table log', 'Table log', 'Markers and what has happened this session'],
  ['Quick help', 'Quick help', 'An answer for what the players just did, or a new idea'],
];
// The shell: the sidebar, top bar, section tabs and dialog frame around the current view.
function HomeScreen() {
  const desk = useDesk();
  const theme = useTheme();
  const appUpdate = useUpdate();
  const {
    setView,
    backStack,
    referenceId,
    setReferenceId,
    workspaceSections,
    commandOpen,
    setCommandOpen,
    recordingActive,
    recorderSlot,
    setRecordingActive,
    view,
    ai,
    backup,
    busy,
    progress,
    notice,
    setNoticeHeld,
    undo,
    undoLast,
    error,
    setError,
    campaigns,
    setActive,
    setSessionId,
    ready,
    loadFailed,
    openInstead,
    campaign,
    session,
    saving,
    autoSaved,
    saveAnnouncement,
    update,
    modal,
    setModal,
    clashes,
    openClashes,
    foughtThere,
    setNotice,
    live,
    playing,
    runScreen,
    play,
    openPlayScreen,
    openRun,
    startGame,
    leaveGame,
    setExpanded,
    setTab,
    fileRef,
    modalRef,
    closeDialog,
    record,
    importData,
    setCampaigns,
    goBack,
    showReference,
    goTo,
    openFight,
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
  } = desk;
  // The first of what was just added that may clash later. On the Play screen the bar at the bottom has it, and any dialog
  // but Wrap up is finished first.
  const clash = (modal ? modal === 'wrap' : !playing) ? clashes.fresh[0] : undefined;
  // Names that open a stat block: the playbook's and the homebrew copies'.
  const statblocks = memory.playbook?.statblocks,
    homebrew = memory.homebrew;
  const creatureNames = useMemo(
    () =>
      statblocks || homebrew
        ? [...(statblocks || []), ...(homebrew || [])].map((b) => b.name)
        : undefined,
    [statblocks, homebrew],
  );
  const openAsk = () => {
    setError('');
    setModal('ask');
  };
  // Until the saved campaigns arrive, show a quiet opening screen instead of flashing the demo campaign's layout.
  if (!ready)
    return (
      <div className="app-opening">
        <span className="app-opening-mark">
          <Compass size={22} />
        </span>
        <p role="status" aria-live="polite">
          {error || 'Opening your campaigns…'}
        </p>
        {!error && <small>The first time after an update can take a minute or two.</small>}
        {loadFailed && (
          <OpenRecovery
            onOpen={(data, note) => {
              openInstead(data);
              if (note) setNotice(note.trim());
            }}
          />
        )}
      </div>
    );
  return (
    <DeskContext.Provider value={desk}>
      <FoundryKeeper
        campaign={campaign}
        session={session}
        setCampaigns={setCampaigns}
        onFight={foughtThere}
      />
      <CampaignLinks.Provider
        value={{
          campaign,
          pages: memory.pages,
          onOpen: showReference,
          onGo: goTo,
          onFight: openFight,
          onPlayOpen: (id) => {
            if (live && view === 'Session desk') markOpened(session.id, id);
          },
          creatures: creatureNames,
        }}
      >
        <div className={'app' + (live || playing ? ' live' : '') + (playing ? ' playing' : '')}>
          <a
            className="skip-link"
            href="#main"
            onClick={(e) => {
              e.preventDefault();
              document.querySelector('main')?.focus();
            }}
          >
            Skip to main content
          </a>
          {/* While it shows, the rest of the app stays where it is behind it: a recording must not stop. */}
          {playing && (
            <Suspense fallback={<div className="play-screen" />}>
              <PlayScreen key={campaign.id + session.id} />
            </Suspense>
          )}
          {commandOpen && (
            <QuickNavigation
              campaign={campaign}
              onOpen={(hit) =>
                playing && hit.kind === 'Play'
                  ? play.openPage(
                      { kind: 'card', id: hit.id, sessionId: hit.sessionId },
                      roomOf(desk),
                    )
                  : hit.kind === 'Wiki'
                    ? showReference(hit.id)
                    : ['Creature', 'Encounter'].includes(hit.kind)
                      ? openWorkspace(hit)
                      : openHit(hit)
              }
              onRule={openWorkspace}
              campaigns={campaigns}
              onElsewhere={openElsewhere}
              onClose={() => setCommandOpen(false)}
              actions={[
                ...nav.map(([name]) => ({
                  label:
                    areas
                      .flatMap((a) => a.views.map((v) => ({ ...v, area: a.label })))
                      .find((v) => v.view === name)?.label || name,
                  detail:
                    (
                      {
                        'Session desk': 'Run the current session',
                        Foresight: 'Prep brief, likely plays, world state and forecast',
                        'World wiki': 'People, places, and discoveries',
                        Maps: 'Map images with pins for places and people',
                        'Session journal': 'Record, transcribe, and review',
                        'Campaign hub': 'Search the campaign and follow connections',
                        'Relationship web': 'See how people, places and factions connect',
                        'Next session': 'Prepare the next chapter',
                        'Rules library': 'Search offline spells, creatures and rules',
                      } as Record<string, string>
                    )[name] || 'Open campaign workspace',
                  run: () => (name === 'Session desk' ? openRun() : setView(name)),
                })),
                ...guideSections(session.plan)
                  .filter((s) => /^Scene \d/.test(s))
                  .map((s) => ({
                    label: s,
                    detail: 'Session notes · ' + session.title,
                    run: () => {
                      setView('Session desk');
                      setTab('Notes');
                      if (playing || (live && runScreen === 'play'))
                        play.lookAt(sceneTitled(sessionScenes(session), s));
                      else jumpToHeading(s);
                    },
                  })),
                ...deskTabs.map(([label, tab, detail]) => ({
                  label,
                  detail,
                  run: () => {
                    setView('Session desk');
                    setTab(tab);
                  },
                })),
                {
                  label: 'Ask the campaign',
                  detail: 'Ask Claude a question and get an answer from your wiki and history',
                  run: openAsk,
                },
                {
                  label: 'Dice tray',
                  detail:
                    'Private rolls: any die, a modifier, advantage, or a typed roll like 2d6+3',
                  run: () => setModal('dice'),
                },
                {
                  label: 'AI & backups',
                  detail: 'Set your Claude key and model, and manage backups',
                  run: () => setModal('data'),
                },
                {
                  label: 'Switch theme',
                  detail: themeLabel[theme.theme] + ' (light or dark)',
                  run: theme.next,
                },
                {
                  label: 'Record an outcome',
                  detail: 'Capture what the players actually did',
                  run: () => record(),
                },
              ]}
            />
          )}
          <aside className="sidebar">
            <a
              className="brand"
              href="#"
              onClick={(e) => {
                e.preventDefault();
                setView('Session desk');
              }}
            >
              <span className="brandmark">
                <Compass size={26} />
              </span>
              <span>
                waypoint<span className="brand-sub">THE DM’S COMPANION</span>
              </span>
            </a>
            <div className="campaign-picker">
              <span className="eyebrow">YOUR CAMPAIGN</span>
              <select
                aria-label="Choose campaign"
                value={campaign.id}
                disabled={!!busy || recordingActive}
                onChange={(e) => {
                  setActive(e.target.value);
                  setSessionId('');
                  setExpanded(null);
                }}
              >
                {campaigns.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="tiny">
                <span className="dot" /> {campaign.sessions.length} session
                {campaign.sessions.length !== 1 ? 's' : ''}
                {campaign.id === 'demo' ? ' · Example campaign' : ''}
              </span>
            </div>
            <nav aria-label="Main navigation">
              {areas.map((a) => (
                <button
                  key={a.label}
                  className={area === a ? 'navitem active' : 'navitem'}
                  aria-current={area === a ? 'page' : undefined}
                  onClick={() =>
                    setView(
                      workspaceSections.current[campaign.id + ':' + a.label] || a.views[0].view,
                    )
                  }
                >
                  <a.icon size={18} />
                  <span>{a.label}</span>
                  {a.label === 'Journal' && reviewCount > 0 && (
                    <span className="nav-count">{reviewCount}</span>
                  )}
                </button>
              ))}
              <button className="navitem mobile-settings" onClick={() => setModal('data')}>
                <Settings2 size={16} /> Backups
              </button>
            </nav>
            <button
              className="new-campaign"
              disabled={recordingActive}
              onClick={() => setModal('new')}
            >
              <Plus size={17} /> New campaign
            </button>
            <div className="side-bottom">
              <div className="side-note">
                <Feather size={21} />
                <p>
                  The best stories take
                  <br />
                  unexpected turns.
                </p>
              </div>
              {appUpdate.status?.state === 'ready' && (
                <button
                  className="navitem update-ready"
                  title={
                    'Version ' +
                    appUpdate.status.available +
                    ' is downloaded. Waypoint closes, installs it and opens again.'
                  }
                  onClick={() =>
                    appUpdate
                      .restart()
                      .catch((e) =>
                        setError(e instanceof Error ? e.message : 'The update could not start.'),
                      )
                  }
                >
                  <RefreshCw size={17} /> Restart to update
                </button>
              )}
              <FoundryStatusButton campaign={campaign} onOpen={() => setModal('foundry')} />
              <FoundryGameLink campaign={campaign} className="navitem foundry-open" closedOnly />
              <button
                className={'navitem' + (ai ? '' : ' ai-off')}
                aria-label={'AI & backups' + (ai ? '' : ' (AI off)')}
                title={ai ? undefined : 'AI is off. Add a key in AI & backups to use it.'}
                onClick={() => setModal('data')}
              >
                <Settings2 size={17} /> AI & backups
              </button>
              <button
                className="navitem"
                aria-label={themeLabel[theme.theme] + '. Switch theme'}
                title="Switch between light and dark"
                onClick={theme.next}
              >
                <SunMoon size={17} /> {themeLabel[theme.theme]}
              </button>
              <div className="dm-avatar">
                <span>DM</span>
                <div>
                  Dungeon Master
                  <small>
                    {saving
                      ? 'Saving…'
                      : !autoSaved
                        ? 'Backup needed'
                        : backup.status?.failed
                          ? 'Saved, but not backed up'
                          : backup.status?.last
                            ? 'Backed up ' + dayWords(backup.status.last)
                            : 'Saved on this computer'}
                  </small>
                </div>
                <span className="status-dot" />
              </div>
            </div>
          </aside>
          <div className="workspace">
            <header className="topbar">
              <button
                className="icon-button workspace-back"
                aria-label="Back to previous screen"
                title="Back to previous screen"
                disabled={!backStack.length}
                onClick={goBack}
              >
                <ArrowLeft size={18} />
              </button>
              <div className="breadcrumb sr-only">
                {campaign.name}
                <ChevronRight size={14} />
                <span>{area.label}</span>
                <ChevronRight size={14} />
                <span>{pageLabel}</span>
              </div>
              <div className="top-actions">
                <button
                  className="button command-trigger"
                  aria-label="Search campaign (Control K)"
                  title="Quick navigation · Ctrl+K"
                  onClick={() => setCommandOpen(true)}
                >
                  <Search size={15} />
                  <span>Search campaign</span>
                  <kbd>Ctrl K</kbd>
                </button>
                <button
                  className="button ask-trigger"
                  aria-label="Ask the campaign"
                  title="Ask the campaign"
                  onClick={openAsk}
                >
                  <MessageCircleQuestion size={15} />
                  <span>Ask</span>
                </button>
                <button
                  className="button dice-launch"
                  aria-label="Dice tray"
                  title="Dice tray"
                  onClick={() => setModal('dice')}
                >
                  <Dices size={15} />
                  <span>Dice</span>
                </button>
                <span className="save-status">
                  <Check size={13} />
                  {ready
                    ? saving
                      ? 'Saving…'
                      : autoSaved
                        ? 'All changes saved'
                        : 'Save unavailable'
                    : 'Loading…'}
                </span>
                {live && view !== 'Session desk' && (
                  <button className="button primary" onClick={() => setView('Session desk')}>
                    <Play size={14} />
                    Back to the game
                  </button>
                )}
                <button
                  className={'button ' + (live && view === 'Session desk' ? 'primary' : '')}
                  onClick={() => {
                    if (live) leaveGame();
                    else if (runScreen === 'play') openPlayScreen();
                    else startGame();
                    setView('Session desk');
                  }}
                >
                  {live ? <X size={14} /> : <Play size={14} />}
                  {runScreen === 'play'
                    ? live
                      ? 'Leave the game'
                      : 'Play screen'
                    : live
                      ? 'Exit live mode'
                      : 'Live mode'}
                </button>
              </div>
            </header>
            <main
              id="main"
              tabIndex={-1}
              className={view === 'Rules library' ? 'fill-height' : undefined}
            >
              <div className="workspace-header">
                <div className="page-heading">
                  <div>
                    <h1>{area.label}</h1>
                  </div>
                  {view === 'Chronicle' ? (
                    <div className="heading-actions">
                      <button
                        className="button"
                        onClick={() => {
                          setError('');
                          setModal('recap');
                        }}
                      >
                        <ScrollText size={15} /> Import recap
                      </button>
                      <button className="button primary" onClick={() => record()}>
                        <Plus size={16} /> Record an event
                      </button>
                    </div>
                  ) : null}
                </div>
                {area.label === 'Session' ? (
                  <SessionGuide />
                ) : (
                  <nav className="workspace-tabs" aria-label={area.label + ' sections'}>
                    {area.views.map((item) => (
                      <button
                        key={item.view}
                        className={view === item.view ? 'selected' : ''}
                        aria-current={view === item.view ? 'page' : undefined}
                        onClick={() => setView(item.view)}
                      >
                        {item.label}
                        {item.view === 'Discoveries' && reviewCount > 0 && (
                          <span className="nav-count">{reviewCount}</span>
                        )}
                      </button>
                    ))}
                  </nav>
                )}
                <div className="workspace-context">
                  {[
                    'Session desk',
                    'Foresight',
                    'Next session',
                    'Rules library',
                    'Player site',
                    'Party & preferences',
                  ].includes(view) && (
                    <label>
                      Session
                      <select
                        aria-label="Current session"
                        disabled={!!busy || recordingActive}
                        value={session.id}
                        onChange={(e) => {
                          setSessionId(e.target.value);
                          setExpanded(null);
                        }}
                      >
                        {campaign.sessions.map((s, i) => (
                          <option key={s.id} value={s.id}>
                            {sessionLabel(s.title, i + 1)}
                            {s.done ? ' ✓' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
              {error && (
                <div className="alert" role="alert">
                  <span>{error}</span>
                  <button aria-label="Dismiss error" onClick={() => setError('')}>
                    <X size={16} />
                  </button>
                </div>
              )}
              {view === 'Session desk' && !playing && <SessionDeskView />}
              {view === 'Campaign' && <CampaignOutlineView />}
              {view === 'Party & preferences' && <PartyView />}
              {view === 'Discoveries' && <DiscoveriesView />}
              {view === 'Chronicle' && <ChronicleView />}
              {view === 'Rules library' && <RulesView />}
              {view === 'Saved material' && <SavedMaterialView />}
              <SessionRecorder
                campaign={campaign}
                sessionId={session.id}
                visible={view === 'Session journal'}
                slot={recorderSlot}
                update={update}
                onActive={setRecordingActive}
              />
              {(view === 'Session journal' || view === 'World wiki' || view === 'Next session') && (
                <MemoryView view={view} />
              )}
              {view === 'Foresight' && <ForesightView />}
              {view === 'Campaign hub' && <HubView />}
              {view === 'Relationship web' && <WebView />}
              {view === 'Player site' && <PlayerSiteView />}
              {view === 'Player handouts' && <HandoutsView />}
              {view === 'Maps' && <MapsView />}
            </main>
          </div>
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {notice}
          </div>
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {saveAnnouncement}
          </div>
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {clash && 'May clash later: ' + clash.title + '.'}
          </div>
          {/* The Play screen says it in its own bar. What may clash later stays until it is looked at or closed. */}
          {(notice || clash) && (!playing || modal) && (
            <div
              className={'toast' + (notice ? '' : ' clash-note')}
              aria-hidden={undo || clash ? undefined : true}
              onPointerEnter={() => setNoticeHeld(true)}
              onPointerLeave={() => setNoticeHeld(false)}
              onFocus={() => setNoticeHeld(true)}
              onBlur={() => setNoticeHeld(false)}
            >
              {notice ? (
                <CheckCircle2 size={17} aria-hidden="true" />
              ) : (
                <TriangleAlert size={17} aria-hidden="true" />
              )}
              <span aria-hidden="true">{notice || clash!.title}</span>
              {undo && (
                <button type="button" className="toast-undo" onClick={undoLast}>
                  <Undo2 size={14} />
                  Undo
                </button>
              )}
              {clash && (
                <button
                  type="button"
                  className="toast-undo toast-clash"
                  onClick={() => openClashes()}
                >
                  {notice && <TriangleAlert size={14} aria-hidden="true" />}
                  {clashes.fresh.length > 1
                    ? clashes.fresh.length + ' may clash later'
                    : 'May clash later'}
                </button>
              )}
              {clash && !notice && (
                <button
                  type="button"
                  className="toast-close"
                  aria-label="Not now"
                  onClick={clashes.seen}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          )}
          {busy && (
            <div className="generating" role="status">
              <Sparkles className="spin" size={17} />{' '}
              {busy === 'campaign'
                ? 'Writing your campaign…'
                : busy === 'next'
                  ? 'Writing the next session…'
                  : busy === 'prepare'
                    ? 'Writing paths for this session…'
                    : busy === 'path'
                      ? 'Finding another path…'
                      : busy === 'ask'
                        ? 'Looking through your campaign…'
                        : busy === 'assist'
                          ? 'Drafting changes for you to review…'
                          : busy === 'memory'
                            ? 'Finding people, places and threads for the wiki…'
                            : busy === 'tale'
                              ? 'Telling the night…'
                              : 'Writing…'}
              <small className="generating-progress">
                {progress || 'You can keep reading your notes.'}
              </small>
              <button className="cancel-generation" onClick={() => window.waypoint?.cancel()}>
                Stop waiting
              </button>
            </div>
          )}
          {modal && (
            <div
              className="modal-overlay"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget && !busy) closeDialog();
              }}
            >
              <div
                className={
                  'modal ' + (modal === 'card' ? 'wide' : modal === 'wrap' ? 'wrap-dialog' : '')
                }
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-title"
              >
                <button
                  className="modal-close icon-button"
                  aria-label="Close dialog"
                  onClick={closeDialog}
                >
                  <X size={21} />
                </button>
                <DialogBody />
              </div>
            </div>
          )}
          {referenceId && (
            <ReferencePanel
              key={campaign.id + referenceId}
              campaign={campaign}
              pageId={referenceId}
              onClose={() => setReferenceId(null)}
              onOpen={openWorkspace}
              onPin={toggleReference}
            />
          )}
          <input
            ref={fileRef}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={(e) => importData(e.target.files?.[0])}
          />
        </div>
      </CampaignLinks.Provider>
    </DeskContext.Provider>
  );
}
export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeScreen />
    </Suspense>
  );
}
