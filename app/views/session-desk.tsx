import BookText from '../../components/book-text';
import TableCoach from '../../components/table-coach';
import SessionPaths from '../../components/session-paths';
import { lazy, Suspense, useRef, useState } from 'react';
import TableMarkers from '../../components/table-markers';
import LiveLookup from '../../components/live-lookup';
import NotesBar from '../../components/notes-bar';
import PlanOutline from '../../components/plan-outline';
import LastTime from '../../components/last-time';
import LeftOpen from '../../components/left-open';
import Welcome from '../../components/welcome';
import SetupChecklist from '../../components/setup-checklist';
import LeftBehind, { useMissedCards } from '../../components/left-behind';
import { firstScene, sceneNotes, sessionScenes, useNowScene } from '../../lib/scene-now';
import SceneStep from '../../components/scene-step';
import { draftPage, memoryOf } from '../../lib/memory';
import { guideSections, importNote, planParts } from '../../lib/session-notes';
import { holdHeading, jumpToHeading } from '../../lib/plan-jump';
import {
  Sparkles,
  ChevronRight,
  Plus,
  ArrowUpRight,
  Feather,
  RefreshCw,
  Dices,
  CheckCircle2,
  Telescope,
  Play,
  BookOpen,
} from 'lucide-react';
import { Branch } from '../../lib/campaign';
import { count } from '../../lib/plural';
import { ViewLoading } from '../desk-shared';
import { useDeskContext } from '../use-desk';
import { useDeskPlace } from '../use-desk-place';
import { usePlanGuide } from '../use-plan-guide';
import IdeaPanel from '../idea-panel';
import { Nearby, PinnedIdea } from '../nearby';
import SessionLog from '../session-log';
import { FoundryNotesRow } from '../../components/foundry-live';
const SessionCombat = lazy(() => import('../../components/session-combat'));

// The session desk: the current session’s notes, plays, table tools and history.
export function SessionDeskView() {
  const {
    targetHit,
    setView,
    setPlanTitle,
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
    historyReturn,
    setHistoryReturn,
    runScreen,
    setRunScreen,
    prepare,
    addPath,
    record,
    deskTab,
    deskCard,
    planPlays,
    bookPlays,
    fightFrom,
    fought,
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
    openPlayScreen,
    startGame,
    wrapUp,
    carryOn,
    openHit,
  } = useDeskContext();
  // Anything recorded tonight: until then the desk opens on last time's recap.
  const tonight =
    campaign.events.some((e) => e.sessionId === session.id) ||
    (memory.markers || []).some((k) => k.sessionId === session.id);
  const planBook = planParts(session.plan).book;
  const pb = memory.playbook;
  // The scene the table is in: the notes bar's and the Paths tab's "Now", and the map Foundry shows.
  const [nowScene, setNowScene] = useNowScene(session.id);
  // The scene Create an idea writes for: the table's, unless the DM picks another there (which moves nothing).
  const [ideaPick, setIdeaPick] = useState({ session: '', now: '', scene: '' }),
    ideaScene =
      ideaPick.session === session.id && ideaPick.now === nowScene ? ideaPick.scene : nowScene;
  // The scene the table just left: its cards opened but never recorded are asked about.
  const scenes = sessionScenes(session),
    missed = useMissedCards(campaign, session, nowScene, scenes, live);
  const reminder = <LeftBehind missed={missed} onRecord={(p) => quickRecord(p as Branch)} />;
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
  // The guide's heading for a scene: "Scene 3: The port (optional)" for the plays' "Scene 3: The port".
  const headingOf = (scene: string) =>
    guideSections(session.plan).find((t) => t === scene || t.startsWith(scene + ' ('));
  // The game opens on what the DM says first: last time's recap, or else the scene's own script.
  function landOnScript() {
    const heading = headingOf(nowScene || firstScene(scenes)),
      recap = document.querySelector('.last-time-card[open]');
    if (recap && !tonight) recap.scrollIntoView({ block: 'start' });
    else if (heading) jump(heading);
    else document.getElementById('main')?.scrollTo({ top: 0 });
  }
  const fightPlay = session.branches.find((b) => b.id === fightFrom?.playId);
  const planGuide = usePlanGuide(session, pb);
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
                    className={
                      'button primary start-game' + (runScreen === 'play' ? ' to-play' : ' small')
                    }
                    onClick={() => {
                      startGame();
                      // Once the live screen is laid out: the bars above the notes change height as the game starts.
                      setTimeout(landOnScript, 80);
                    }}
                  >
                    <Play size={runScreen === 'play' ? 18 : 14} />
                    <span>
                      {runScreen === 'play' && <small>On the Play screen</small>}
                      {tonight ? 'Back to the table' : 'Start the game'}
                    </span>
                  </button>
                )}
                {(live || tonight) && !session.done && (
                  <button className="text-button" onClick={() => record()}>
                    <Plus size={14} />
                    Record what happened
                  </button>
                )}
                {(live || tonight || session.done) && (
                  <button className="text-button wrap-session" onClick={wrapUp}>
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
                {runScreen === 'classic' && (
                  <button
                    className="text-button"
                    onClick={() => {
                      setRunScreen('play');
                      if (live) setTab('Notes');
                      else openPlayScreen();
                    }}
                  >
                    <BookOpen size={14} />
                    Use the new Play screen
                  </button>
                )}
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

          <LeftOpen
            key={session.id}
            campaign={campaign}
            session={session}
            onWrapUp={wrapUp}
            onGoOn={carryOn}
          />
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
          <PinnedIdea />
          {live && memory.playbook && (
            <LiveLookup
              campaign={campaign}
              session={session}
              pb={memory.playbook}
              scene={nowScene}
              onPlayed={played}
              onQuick={(p, sid) => quickRecord(p as Branch, sid)}
              onOpen={(hit) => {
                if (hit.kind === 'Wiki') showReference(hit.id);
                else if (hit.kind === 'Creature') showReference('creature:' + hit.title);
                else if (['Encounter', 'Material'].includes(hit.kind)) openWorkspace(hit);
                else openHit(hit);
              }}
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
                onFought={live ? fought : undefined}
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
                        const heading = ahead ? headingOf(scene) : '';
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
          {deskTab === 'Table log' && <SessionLog />}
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
            <IdeaPanel
              scene={ideaScene}
              onScene={(scene) => setIdeaPick({ session: session.id, now: nowScene, scene })}
              play={openPlay}
            />
          ) : null}
          <Nearby />
        </aside>
      </div>
    </>
  );
}
