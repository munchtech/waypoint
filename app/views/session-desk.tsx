import BookText from '../../components/book-text';
import MentionTextarea from '../../components/mention-textarea';
import SessionRules from '../../components/session-rules';
import MaterialBody from '../../components/material-body';
import InlineMarks from '../../components/inline-marks';
import TableCoach from '../../components/table-coach';
import SessionPaths from '../../components/session-paths';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import TableMarkers from '../../components/table-markers';
import LiveLookup from '../../components/live-lookup';
import NotesBar from '../../components/notes-bar';
import PlanOutline from '../../components/plan-outline';
import LastTime from '../../components/last-time';
import Welcome from '../../components/welcome';
import SetupChecklist from '../../components/setup-checklist';
import IdeaStarters, { sceneName } from '../../components/idea-starters';
import {
  firstScene,
  sceneNotes,
  sceneShort,
  sessionScenes,
  useNowScene,
} from '../../lib/scene-now';
import { missedPlays, notPlayed, useOpenedPlays } from '../../lib/opened-plays';
import SceneStep from '../../components/scene-step';
import MissedPlays from '../../components/missed-plays';
import { pauseFoundry } from '../../lib/foundry-live';
import { draftPage, memoryOf } from '../../lib/memory';
import { pageName } from '../../lib/page-name';
import { trackerStatus } from '../../lib/trackers';
import {
  guideSections,
  importNote,
  planParts,
  ruleUses,
  withFightLinks,
  withFightRoster,
} from '../../lib/session-notes';
import { holdHeading, jumpToHeading } from '../../lib/plan-jump';
import { sessionEncounters } from '../../lib/combat';
import {
  Sparkles,
  ScrollText,
  ChevronRight,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Feather,
  X,
  RefreshCw,
  Dices,
  CheckCircle2,
  Undo2,
  Telescope,
  KeyRound,
  Play,
} from 'lucide-react';
import { Branch } from '../../lib/campaign';
import { count } from '../../lib/plural';
import { ViewLoading } from '../desk-shared';
import { useDeskContext } from '../use-desk';
import { useDeskPlace } from '../use-desk-place';
import { FoundryNotesRow, FoundryTableLog } from '../../components/foundry-live';
const SessionCombat = lazy(() => import('../../components/session-combat'));

// The session desk: the current session’s notes, plays, table tools and history.
export function SessionDeskView() {
  const {
    targetHit,
    setView,
    setPlanTitle,
    setEventSession,
    aiStatus,
    ai,
    busy,
    campaign,
    session,
    update,
    updateSession,
    setModal,
    live,
    setSeedPage,
    setTab,
    expanded,
    setExpanded,
    setDraft,
    setOutcome,
    setOutcomeStyle,
    setRating,
    setEditingEvent,
    setCardResult,
    historyReturn,
    setHistoryReturn,
    pinnedCard,
    promptDraft,
    quick,
    kind,
    setQuick,
    setKind,
    prepare,
    addPath,
    improvise,
    record,
    deskTab,
    deskCard,
    planPlays,
    bookPlays,
    fightFrom,
    quickRecord,
    played,
    coachPrompt,
    showReference,
    openWorkspace,
    navigate,
    memory,
    setNotice,
    setError,
    helpOpen,
    setHelpOpen,
    campaigns,
    setAskMode,
    setSessionId,
    setLive,
  } = useDeskContext();
  // Anything recorded tonight: until then the desk opens on last time's recap.
  const tonight =
    campaign.events.some((e) => e.sessionId === session.id) ||
    (memory.markers || []).some((k) => k.sessionId === session.id);
  const { guide: guideText, book: planBook } = planParts(session.plan);
  const pb = memory.playbook;
  const pinnedPages = memory.pages.filter((page) => memory.pins?.includes(page.id)).slice(0, 5);
  // The scene the table is in: the notes bar's and the Paths tab's "Now", and the map Foundry shows.
  const [nowScene, setNowScene] = useNowScene(session.id);
  // The scene Create an idea writes for: the table's, unless the DM picks another there (which moves nothing).
  const [ideaPick, setIdeaPick] = useState({ session: '', now: '', scene: '' }),
    ideaScene =
      ideaPick.session === session.id && ideaPick.now === nowScene ? ideaPick.scene : nowScene;
  // The scene the table just left: its cards opened but never recorded are asked about.
  const scenes = sessionScenes(session),
    [was, setWas] = useState({ session: session.id, now: nowScene, left: '' });
  if (was.session !== session.id || was.now !== nowScene) {
    const onward = scenes.indexOf(nowScene) > scenes.indexOf(was.now);
    setWas({
      session: session.id,
      now: nowScene,
      left: was.session === session.id && onward ? was.now : '',
    });
  }
  const openedTonight = useOpenedPlays(session.id),
    missed =
      live && was.left && was.session === session.id
        ? missedPlays(campaign, session, openedTonight, was.left)
        : [];
  const reminder = (
    <MissedPlays
      title={'Did any of these happen in ' + sceneShort(was.left) + '? Click the ones that did.'}
      plays={missed}
      onRecord={(p) => quickRecord(p as Branch)}
      onDone={() => {
        notPlayed(
          session.id,
          missed.map((p) => p.id),
        );
        setWas((w) => ({ ...w, left: '' }));
      }}
    />
  );
  const openPlay =
    deskTab === 'Paths'
      ? [...session.branches, ...(pb?.anytime || [])].find((p) => p.id === expanded)
      : undefined;
  const tabs = useRef<HTMLDivElement>(null);
  useDeskPlace(campaign.id, session.id, deskTab, targetHit, tabs);
  // The scene last jumped to, from the notes bar or the outline beside the notes.
  const [jumped, setJumped] = useState({ session: '', title: '' }),
    jumpedTo = jumped.session === session.id ? jumped.title : '';
  const jump = (title: string) => {
    // Looking ahead in the notes moves nothing at the table: SceneStep, in the notes bar, does that.
    setJumped({ session: session.id, title });
    jumpToHeading(title);
  };
  const fightPlay = session.branches.find((b) => b.id === fightFrom?.playId);
  const planGuide = useMemo(() => {
    const fights = sessionEncounters(pb, session.id);
    const names = [
      ...new Set(
        fights.flatMap((e) =>
          e.creatures.map(
            (c) => pb?.statblocks.find((b) => b.id === c.statblock)?.name || c.base || c.name,
          ),
        ),
      ),
    ];
    return withFightRoster(withFightLinks(ruleUses(guideText), fights), names);
  }, [guideText, pb, session.id]);
  return (
    <>
      {historyReturn && (
        <button
          className="button history-return"
          onClick={() => {
            setView('Chronicle');
            setHistoryReturn(false);
          }}
        >
          Back to filtered history
        </button>
      )}
      {campaigns.length === 1 && campaign.id === 'demo' && (
        <Welcome onStart={() => setModal('new')} />
      )}
      {/* Setup is for before the first game; at the table it only gets in the way. */}
      {!live && (
        <SetupChecklist
          compact={!!session.plan.trim()}
          campaign={campaign}
          update={update}
          notify={setNotice}
          onGo={(step) =>
            setView(
              step === 'party'
                ? 'Party & preferences'
                : step === 'known'
                  ? 'World wiki'
                  : 'Player site',
            )
          }
          onPlan={() => {
            const first = campaign.sessions[0];
            setSessionId(first.id);
            setPlanTitle(first.title);
            setDraft(first.plan);
            setModal('plan');
          }}
          onAsk={() => {
            setError('');
            setAskMode('assist');
            setModal('ask');
          }}
          onImport={() => setView('Session journal')}
        />
      )}
      <div className="desk-grid">
        <section className="desk-main">
          <div className="session-hero">
            <div className="hero-content">
              <div className="hero-label">
                <span className="pill">SESSION {campaign.sessions.indexOf(session) + 1}</span>
                <span>
                  {session.done
                    ? 'Played'
                    : live
                      ? 'Live now'
                      : tonight
                        ? 'In progress'
                        : 'Not played yet'}
                </span>
              </div>
              <h2>{session.title}</h2>
              {session.summary && !importNote(session.summary) && (
                <p title={session.summary}>{session.summary}</p>
              )}
            </div>
            {/* The banner offers what this session needs next: start it, then record and wrap it up, then review it. */}
            <div className="session-toolbar">
              <div className="session-end-actions">
                {!session.done && !live && (
                  <button
                    className="button primary small start-game"
                    onClick={() => {
                      setLive(true);
                      // The desk keeps the tab last used, often the last session's Table log: the game starts on its notes.
                      if (session.plan.trim()) setTab('Notes');
                      document.getElementById('main')?.scrollTo({ top: 0 });
                      // The players can move in Foundry once the game starts here.
                      void pauseFoundry(campaign, false).then(
                        (paused) =>
                          paused === false && setNotice('Foundry is unpaused for the players.'),
                        (e: unknown) =>
                          setNotice(
                            'Foundry is still paused: ' +
                              (e instanceof Error ? e.message : 'it did not answer.'),
                          ),
                      );
                    }}
                  >
                    <Play size={14} />
                    {tonight ? 'Back to the table' : 'Start the game'}
                  </button>
                )}
                {(live || tonight) && !session.done && (
                  <button className="text-button" onClick={() => record()}>
                    <Plus size={14} />
                    Record what happened
                  </button>
                )}
                {(live || tonight || session.done) && (
                  <button className="text-button wrap-session" onClick={() => setModal('wrap')}>
                    <CheckCircle2 size={15} />
                    {session.done ? 'Review session' : 'Wrap up session'}
                  </button>
                )}
                {session.done && (
                  <button
                    className="text-button"
                    onClick={() => updateSession((s) => ({ ...s, done: false }))}
                  >
                    Mark unfinished
                  </button>
                )}
                <button
                  className="text-button edit-plan"
                  onClick={() => {
                    setPlanTitle(session.title);
                    setDraft(session.plan);
                    setModal('plan');
                  }}
                >
                  <Feather size={14} />
                  Edit session plan
                </button>
              </div>
            </div>
            <svg className="folio-compass" viewBox="0 0 260 260" aria-hidden="true">
              <circle cx="130" cy="130" r="110" fill="none" stroke="currentColor" />
              <circle
                cx="130"
                cy="130"
                r="92"
                fill="none"
                stroke="currentColor"
                strokeDasharray="2 9"
              />
              <path
                d="M130 6v248M6 130h248M43 43l174 174M43 217L217 43"
                stroke="currentColor"
                opacity=".5"
              />
              <path
                d="M130 37l18 75 75 18-75 18-18 75-18-75-75-18 75-18z"
                fill="none"
                stroke="currentColor"
              />
              <circle cx="130" cy="130" r="18" fill="none" stroke="currentColor" />
            </svg>
            <div className="hero-illustration" aria-hidden="true" />
            <div className="tower-art" aria-hidden="true">
              <div className="moon" />
              <div className="hill back" />
              <div className="tower">
                <div className="roof" />
                <i />
                <i />
                <div className="door" />
              </div>
              <div className="hill front" />
              <div className="star s1">✧</div>
              <div className="star s2">✦</div>
              <div className="star s3">·</div>
            </div>
          </div>

          <LastTime
            card
            open={!tonight}
            campaign={campaign}
            session={session}
            notify={setNotice}
            fail={setError}
          />
          <div className="tabs" ref={tabs}>
            {['Notes', 'Paths', 'Combat', 'Table log'].map((t) => (
              <button
                className={deskTab === t ? 'selected' : ''}
                aria-pressed={deskTab === t}
                key={t}
                onClick={() => setTab(t)}
              >
                {t}
                {t === 'Paths' && <span>{session.branches.length}</span>}
              </button>
            ))}
          </div>
          {pinnedCard && (
            <details className="desk-reference">
              <summary>Pinned reference · {pinnedCard.title}</summary>
              <div className="section-title">
                <div>
                  <span className="eyebrow">PINNED IDEA</span>
                  <h3>{pinnedCard.title}</h3>
                </div>
                <button
                  className="text-button unpin-material"
                  onClick={() => updateSession((s) => ({ ...s, pinnedCardId: undefined }))}
                >
                  <X size={14} />
                  Unpin
                </button>
              </div>
              {pinnedCard.readAloud && (
                <div className="read-aloud">
                  <span className="eyebrow">SAY IT AT THE TABLE</span>
                  <blockquote>
                    <InlineMarks text={pinnedCard.readAloud} />
                  </blockquote>
                </div>
              )}
              <details>
                <summary>Response & possible consequences</summary>
                <MaterialBody body={pinnedCard.body} />
                {pinnedCard.consequence && <p className="prose">{pinnedCard.consequence}</p>}
              </details>
              <button
                className="text-button"
                onClick={() => {
                  setCardResult(pinnedCard);
                  setModal('card');
                }}
              >
                Open full card <ArrowUpRight size={13} />
              </button>
            </details>
          )}
          {live && memory.playbook && (
            <LiveLookup
              campaign={campaign}
              session={session}
              pb={memory.playbook}
              onPlayed={played}
              onQuick={(p, sid) => quickRecord(p as Branch, sid)}
              onIdea={(what) =>
                coachPrompt(
                  `The players just did this, and no prepared play covers it: ${what}\nGive me a concise, playable DM response for this scene.`,
                )
              }
            />
          )}
          {live && (
            <TableMarkers
              campaign={campaign}
              sessionId={session.id}
              update={update}
              onMakePage={(seed) => {
                setSeedPage(draftPage(seed));
                setView('World wiki');
              }}
              compact
            />
          )}
          {deskTab === 'Paths' && (
            <>
              {campaign.events.some((e) => e.sessionId === session.id) && (
                <div className="choice-follow-through">
                  <div>
                    <span className="eyebrow">THIS SESSION SO FAR</span>
                    <strong>
                      {count(
                        campaign.events.filter((e) => e.sessionId === session.id).length,
                        'choice',
                      )}{' '}
                      recorded this session
                    </strong>
                    <p>
                      Preparation uses confirmed outcomes and enjoyment feedback. Refresh paths when
                      you want new suggestions.
                    </p>
                  </div>
                  <div>
                    <button className="text-button" onClick={() => setTab('Table log')}>
                      Review choices <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              )}
              <div className="section-title">
                <div>
                  <h3>What the players might do</h3>
                </div>
                <div className="path-actions">
                  {memory.playbook && (
                    <button className="text-button" onClick={() => setView('Foresight')}>
                      <Telescope size={14} />
                      Prep brief and world state
                    </button>
                  )}
                  {session.branches.length > 0 && (
                    <button
                      className="text-button"
                      disabled={!!busy || !session.plan.trim()}
                      title="Keep these paths and add one the players might take instead"
                      onClick={addPath}
                    >
                      <Plus size={14} className={busy === 'path' ? 'spin' : ''} />
                      {busy === 'path' ? 'Adding…' : 'Add one path'}
                    </button>
                  )}
                  <button
                    className="text-button"
                    disabled={!!busy || !session.plan.trim()}
                    onClick={prepare}
                  >
                    <RefreshCw size={14} className={busy === 'prepare' ? 'spin' : ''} />
                    {busy === 'prepare' ? 'Preparing…' : 'Prepare paths'}
                  </button>
                </div>
              </div>
              {reminder}
              <SessionPaths
                key={campaign.id + session.id}
                campaign={campaign}
                session={session}
                expanded={expanded}
                onExpand={setExpanded}
                onPlayed={(p, sid) => played(p as Branch, sid)}
                onQuick={(p, sid) => quickRecord(p as Branch, sid)}
                onAdapt={coachPrompt}
                targetId={targetHit?.kind === 'Play' ? targetHit.id : undefined}
                hideSearch={live && !!memory.playbook}
                update={update}
              />
              <button className="unexpected" onClick={() => record()}>
                <span className="unexpected-icon">
                  <Dices size={21} />
                </span>
                <span>
                  <strong>They did something else. Of course they did.</strong>
                  <small>Capture the unexpected and let the campaign follow.</small>
                </span>
                <Plus size={18} />
              </button>
            </>
          )}
          {deskTab === 'Combat' && (
            <Suspense fallback={<ViewLoading />}>
              <SessionCombat
                key={campaign.id + session.id + (targetHit?.id || '')}
                campaign={campaign}
                session={session}
                target={targetHit}
                from={
                  fightFrom
                    ? {
                        encounterId: fightFrom.encounterId,
                        play: fightPlay?.title,
                        recorded: campaign.events.some((e) => e.branchId === fightPlay?.id),
                        back:
                          fightFrom.tab === 'Notes'
                            ? 'your notes'
                            : fightFrom.tab && 'the ' + fightFrom.tab + ' tab',
                        onBack: () => setTab(fightFrom.tab || 'Notes'),
                        onRecord: () => {
                          if (fightPlay) quickRecord(fightPlay);
                        },
                      }
                    : undefined
                }
                onBrowse={(name) =>
                  openWorkspace({
                    id: '',
                    kind: 'Rule',
                    title: name || '',
                    body: '',
                    status: 'Creature lookup',
                    date: '',
                    score: 0,
                  })
                }
                onEdit={(id) =>
                  navigate('Rules library', {
                    id,
                    kind: 'Creature',
                    title: '',
                    body: '',
                    status: 'Homebrew',
                    date: '',
                    score: 0,
                  })
                }
              />
            </Suspense>
          )}
          {deskTab === 'Notes' && (
            <section className="paper">
              <div className="section-title">
                <div>
                  <h3>Your session plan</h3>
                  {memory.pages.length > 0 && (
                    <p className="note-legend">
                      <span className="legend-page">Blue names</span> open a page.
                      {(pb?.statblocks.length || 0) + (memory.homebrew?.length || 0) > 0 && (
                        <>
                          {' '}
                          <span className="legend-creature">Gold names</span> open a stat block.
                        </>
                      )}
                    </p>
                  )}
                </div>
                <button
                  className="text-button"
                  onClick={() => {
                    setPlanTitle(session.title);
                    setDraft(session.plan);
                    setModal('plan');
                  }}
                >
                  <Feather size={15} /> Edit
                </button>
              </div>
              <NotesBar
                key={session.id}
                sessionId={session.id}
                plan={session.plan}
                roster={memoryOf(campaign).roster || []}
                focus={jumpedTo}
                onJump={jump}
                onRecord={() => record()}
                scene={
                  <>
                    <SceneStep
                      campaign={campaign}
                      session={session}
                      now={nowScene}
                      jumped={jumpedTo}
                      onStart={(scene, ahead) => {
                        setNowScene(scene);
                        // Moving on to the next scene takes the notes there; starting the one being read keeps them.
                        const heading = ahead
                          ? guideSections(session.plan).find(
                              (t) => t === scene || t.startsWith(scene + ' ('),
                            )
                          : '';
                        if (heading) jump(heading);
                        else holdHeading(jumpedTo);
                      }}
                    />
                    {reminder}
                  </>
                }
                foundry={
                  <FoundryNotesRow
                    campaign={campaign}
                    session={session}
                    scene={nowScene}
                    notes={sceneNotes(session.plan, nowScene || firstScene(scenes))}
                    update={update}
                  />
                }
              />
              {planBook ? (
                <>
                  <details className="plan-book">
                    <summary>
                      The book&apos;s short plan
                      <small>
                        The same opening scenes in brief. The guide below runs them in full.
                      </small>
                    </summary>
                    <BookText text={planBook} plays={bookPlays} linkEvery />
                  </details>
                  <div className="plan-guide">
                    <BookText text={planGuide} plays={planPlays} linkEvery />
                  </div>
                </>
              ) : (
                <div className="plan-guide">
                  <BookText text={planGuide} plays={planPlays} linkEvery />
                </div>
              )}
              <p className="muted tiny">
                Planned material. Record actual events separately in the chronicle.
              </p>
            </section>
          )}
          {deskTab === 'Table log' && !live && (
            <TableMarkers
              campaign={campaign}
              sessionId={session.id}
              update={update}
              onMakePage={(seed) => {
                setSeedPage(draftPage(seed));
                setView('World wiki');
              }}
            />
          )}
          {deskTab === 'Table log' && (
            <section className="paper">
              <div className="section-title">
                <h3>What’s happened this session</h3>
                <button className="text-button" onClick={() => record()}>
                  <Plus size={15} /> Record what happened
                </button>
              </div>
              {campaign.events.filter((e) => e.sessionId === session.id).length ? (
                campaign.events
                  .filter((e) => e.sessionId === session.id)
                  .map((e) => (
                    <div className="timeline-item" key={e.id}>
                      <span className="timeline-dot" />
                      <strong>
                        {e.style} · {e.enjoyment}
                      </strong>
                      <p>{e.text}</p>
                      <button
                        className="text-button"
                        onClick={() => {
                          setEditingEvent(e.id);
                          setEventSession(e.sessionId);
                          setOutcome(e.text);
                          setOutcomeStyle(e.style);
                          setRating(e.enjoyment);
                          setModal('outcome');
                        }}
                      >
                        Edit details
                      </button>
                    </div>
                  ))
              ) : (
                <div className="empty">
                  <ScrollText />
                  <h3>Nothing recorded yet</h3>
                  <p>Record a choice from a path card, or add something unexpected.</p>
                </div>
              )}
              <div className="flow-actions">
                <button className="button" onClick={() => setView('Discoveries')}>
                  Review discoveries <ArrowRight size={15} />
                </button>
                <button className="button primary" onClick={() => setModal('wrap')}>
                  {session.done ? 'Review the wrap-up' : 'Wrap up session'} <ArrowRight size={15} />
                </button>
              </div>
            </section>
          )}
          {deskTab === 'Table log' && <FoundryTableLog campaign={campaign} session={session} />}
        </section>
        <aside className="right-rail">
          <section className={'quick-help' + (helpOpen ? ' open' : '')}>
            <button
              className="quick-help-toggle"
              aria-expanded={helpOpen}
              onClick={() => setHelpOpen(!helpOpen)}
            >
              <Sparkles size={16} />
              <span>
                <strong>Quick help</strong>
                <small>The players did something you didn’t plan for?</small>
              </span>
              <ChevronRight size={16} className="quick-help-chevron" />
            </button>
          </section>
          {helpOpen && <TableCoach campaign={campaign} onPrompt={coachPrompt} />}
          {deskTab === 'Notes' && (
            <PlanOutline plan={session.plan} jumped={jumpedTo} onJump={jump} />
          )}
          {live && deskCard && (
            <section className="paper rail-card" aria-label="Table card">
              <BookText text={deskCard} />
            </section>
          )}
          {helpOpen ? (
            <section className="improv-panel">
              <div className="section-title">
                <h3>
                  <Sparkles size={18} />
                  Create an idea
                </h3>
                <span className="spark-emblem">
                  <Sparkles size={20} />
                </span>
              </div>
              <p>
                When the party goes off the map.
                <br />
                Make something that fits your world.
              </p>
              <div className={'inspiration-engine ' + (ai ? 'is-ready' : '')} aria-live="polite">
                <div>
                  <span className={'dot ' + (!ai ? 'off' : '')} />
                  <strong>
                    {ai
                      ? 'Claude is connected'
                      : aiStatus.state === 'checking'
                        ? 'Checking AI…'
                        : 'Claude needs an API key'}
                  </strong>
                </div>
                <p>
                  {ai
                    ? 'Uses your campaign and confirmed events.'
                    : 'Add your Anthropic API key to create new ideas. Saved material is always available.'}
                </p>
                {ai && <small title={aiStatus.model}>{aiStatus.model}</small>}
                {!ai && aiStatus.state !== 'checking' && (
                  <button className="button engine-start" onClick={() => setModal('data')}>
                    <KeyRound size={14} />
                    Add API key
                  </button>
                )}
                <button className="engine-settings" onClick={() => setModal('data')}>
                  {ai ? 'Model & key settings' : 'AI settings'}
                  <ArrowUpRight size={12} />
                </button>
              </div>
              <div className="chips">
                {['DM response', 'NPC', 'Encounter', 'Location', 'Clue', 'Loot', 'Twist'].map(
                  (k) => (
                    <button
                      key={k}
                      className={kind === k ? 'chosen' : ''}
                      aria-pressed={kind === k}
                      onClick={() => {
                        setKind(k);
                        if (k === 'Twist' && !quick)
                          setQuick(
                            'Suggest a foreshadowed twist that builds on our confirmed events.',
                          );
                      }}
                    >
                      {k}
                    </button>
                  ),
                )}
              </div>
              <IdeaStarters
                campaign={campaign}
                session={session}
                kind={kind}
                scene={ideaScene}
                onScene={(scene) => setIdeaPick({ session: session.id, now: nowScene, scene })}
                play={openPlay}
                onPick={setQuick}
              />
              <label className="sr-only" htmlFor="quick-prompt">
                What do you need right now?
              </label>
              <MentionTextarea
                id="quick-prompt"
                value={quick}
                onChange={(e) => setQuick(e.target.value)}
                maxLength={10000}
                placeholder={
                  kind === 'NPC'
                    ? 'A nervous apothecary who knows more than they let on…'
                    : `What kind of ${kind.toLowerCase()} do you need${ideaScene ? ' for ' + sceneName(ideaScene) : ''}?`
                }
                rows={4}
              />
              <div className="prompt-draft-status">
                <span>
                  {promptDraft.failure ? 'Draft not saved' : 'Draft saved for this session'}
                </span>
                {promptDraft.canUndo && (
                  <button onClick={promptDraft.undo}>
                    <Undo2 size={12} />
                    Restore previous prompt
                  </button>
                )}
              </div>
              {promptDraft.failure && (
                <p role="alert" className="engine-error">
                  {promptDraft.failure}
                </p>
              )}
              <button
                className="button primary full"
                disabled={!!busy || !quick.trim() || !ai}
                onClick={() => improvise(ideaScene)}
              >
                <Sparkles size={15} />
                {busy === 'improvise'
                  ? 'Writing…'
                  : !ai
                    ? 'Add an API key first'
                    : `Generate ${kind === 'NPC' ? 'NPC' : kind.toLowerCase()}`}
                <ArrowRight size={15} />
              </button>
              <div className="context-line">
                <span className={'dot ' + (!ai ? 'off' : '')} />
                {ai ? 'Sent to Anthropic when you generate' : 'Add an API key above to generate'}
              </div>
            </section>
          ) : null}
          {(campaign.cards.length > 0 || pinnedPages.length > 0) && (
            <section className="recent-material">
              <div className="section-title">
                <h3>Pinned and nearby</h3>
                {campaign.cards.length > 0 && (
                  <button className="text-button" onClick={() => setView('Saved material')}>
                    View all <ArrowUpRight size={13} />
                  </button>
                )}
              </div>
              {campaign.cards.slice(0, 3).map((card) => {
                const live = trackerStatus(campaign, card);
                return (
                  <button
                    className="recent-material-item"
                    key={card.id}
                    onClick={() => {
                      setCardResult(card);
                      setModal('card');
                    }}
                  >
                    <span>
                      <small>{live ? 'Live tracker' : card.kind}</small>
                      <strong>
                        {card.title}
                        {live && ' · ' + live}
                      </strong>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                );
              })}
              {pinnedPages.length > 0 && (
                <div className="handy-references">
                  {pinnedPages.map((page) => (
                    <button
                      className="recent-material-item"
                      key={page.id}
                      onClick={() => showReference(page.id)}
                    >
                      <span>
                        <small>Pinned · {page.kind}</small>
                        <strong>{pageName(page)}</strong>
                      </span>
                      <ArrowUpRight size={14} />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
          <SessionRules
            references={session.ruleReferences || []}
            onRemove={(id) =>
              updateSession((s) => ({
                ...s,
                ruleReferences: (s.ruleReferences || []).filter((r) => r.id !== id),
              }))
            }
            onBrowse={() => setView('Rules library')}
          />
        </aside>
      </div>
    </>
  );
}
