import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Footprints, MapPin, X } from 'lucide-react';
import BookText from '../../components/book-text';
import type { PlayLinks } from '../../components/book-text-render';
import { useFoundryWorld } from '../../components/foundry-live';
import { useMissedCards } from '../../components/left-behind';
import LeftOpen from '../../components/left-open';
import MissedPlays from '../../components/missed-plays';
import { OpenCard } from '../../components/scene-text';
import TableMarkers from '../../components/table-markers';
import { usePrintCard } from '../../components/use-print-card';
import { useSmallPicture } from '../../components/use-small-picture';
import { useSpotlight } from '../../components/use-spotlight';
import type { Branch } from '../../lib/campaign';
import { sessionEncounters } from '../../lib/combat';
import { curly } from '../../lib/curly';
import {
  dropDetour,
  makeTrip,
  otherTrouble,
  saveDetour,
  tripFromClaude,
  tripPrompt,
  WHOLE,
  type Asked,
  type Detour,
  type Here,
} from '../../lib/detour';
import { foundryOf } from '../../lib/foundry-sync';
import {
  dueNow,
  dueSaid,
  firstDays,
  isScene,
  newlyDue,
  sceneTime,
  sessionStart,
  setTime,
  tickOff,
  timeName,
  withDays,
  type GameTime,
} from '../../lib/game-days';
import { underWay } from '../../lib/left-open';
import { draftPage, memoryOf, removeTableMarker } from '../../lib/memory';
import type { PersonReply, TripReply } from '../../lib/generation-contract';
import {
  addPerson,
  again,
  changePerson,
  dropPerson,
  guestsOf,
  makePerson,
  namesTaken,
  pageFor,
  personFromClaude,
  personOn,
  personPrompt,
  roleOf,
  rumours,
  type Made,
} from '../../lib/made-up';
import { playById } from '../../lib/opened-plays';
import { jotDown, newStamp, takeBack } from '../../lib/record-play';
import { sceneMapFor } from '../../lib/scene-maps';
import {
  firstScene,
  nextScene,
  sceneStates,
  sceneVisits,
  takeBackScene,
  useNowScene,
} from '../../lib/scene-now';
import {
  cardChoice,
  doings,
  learntText,
  otherCards,
  tablePeople,
  wordsOnly,
  type Choice,
  type Fact,
} from '../../lib/scene-page';
import { leastSpotlit } from '../../lib/session-notes';
import BottomBar, { PullPanel } from '../play/bottom-bar';
import { Cast, Learn, Party } from '../play/cast';
import { NightDay } from '../play/day-tile';
import FindBox from '../play/find-box';
import { EndPage, OpeningPage } from '../play/night-pages';
import { CardPage, ChoicePage, FactPage, NotePage } from '../play/page-view';
import { BackTo } from '../play/parts';
import { PersonPage } from '../play/person';
import { NearbyPage, Room, WholePlan } from '../play/rooms';
import { SceneList, SoFar, soFar } from '../play/scene-list';
import SceneView from '../play/scene-view';
import { NightClock, NightMenu, PlayersSee } from '../play/top-bar';
import { TripPanel, TripTools } from '../play/trip';
import { useNight } from '../play/use-night';
import { useDeskContext } from '../use-desk';
import { roomOf, rooms, type PlayPage } from '../use-play';

// The game, on one screen: the night's scenes on the left, the scene the table is in on one page, who is in it on the
// right, and one button that moves on. Pressing anything else only opens it, for the DM alone, and closing it comes back
// to the same place. The scenes are cut from the session's own guide (lib/scene-page).

// How many of a scene's own cards its page shows before the rest wait behind "All of tonight's cards".
const CARDS = 4;
type Panel = '' | 'menu' | 'players' | 'day' | 'clock' | 'mark' | 'trip' | 'pull';
const when = (date?: string) => (date === undefined ? null : Date.parse(date) || 0);

export default function PlayScreen() {
  const desk = useDeskContext(),
    {
      campaign,
      session,
      memory,
      play: place,
      update,
      setTab,
      setModal,
      offerUndo,
      jot,
      live,
      startGame,
      leaveGame,
      wrapUp,
      setRecorderSlot,
    } = desk,
    pb = memory.playbook,
    party = memory.roster || [];
  const [now, setNow] = useNowScene(session.id),
    [counts, light] = useSpotlight(session.id),
    [printing, print] = usePrintCard(),
    [panel, setPanel] = useState<Panel>(''),
    // Which of a scene's boxes is showing, kept while other things open and close.
    [says, setSays] = useState<Record<string, number>>({}),
    { online } = useFoundryWorld(campaign);
  const { pages, trips, whole, cards, opening, end } = useNight(campaign, session),
    scenes = pages.map((p) => p.scene),
    planned = pages.filter((p) => !p.trip && !p.kept).map((p) => p.scene);
  const titleOf = (scene: string) => pages.find((p) => p.scene === scene)?.title || scene,
    // A plan that names no scenes is one page, and the table is in it unless it is on a trip.
    at = scenes.includes(now) ? now : whole ? planned[0] : '',
    started = whole || !!at,
    look = scenes.includes(place.look) && place.look !== at ? place.look : '',
    shown = pages.find((p) => p.scene === (look || at || firstScene(planned))) || pages[0],
    // Until the first scene starts, the night opens on last time.
    before = !started && !look && !!opening,
    visits = sceneVisits(session.id),
    // A trip or a scene from last time never comes next by itself.
    marked = sceneStates(scenes, at, visits, new Set(scenes.filter((s) => !planned.includes(s)))),
    // From a trip, a night whose plan is one page comes back to that page.
    states =
      whole && at !== planned[0] ? new Map([...marked, [planned[0], 'next' as const]]) : marked,
    next = pages.find((p) => states.get(p.scene) === 'next'),
    // An optional scene can be passed over in one press.
    after = next?.optional && started && live ? nextScene(planned, next.scene) : '';
  // The day in the campaign: as saved or, until the DM first sets it, worked out from the scenes so far.
  const dated = !!memory.days || campaign.sessions.indexOf(session) === 0,
    days =
      memory.days ||
      firstDays(
        session.id,
        pages
          .slice(0, scenes.indexOf(at) + 1)
          .filter((p) => !p.optional || visits.some((v) => v.scene === p.scene))
          .map((p) => p.where),
      );
  const room = roomOf(desk),
    open = place.pageOver(room),
    missed = useMissedCards(campaign, session, at, scenes, true),
    foundry = foundryOf(campaign),
    follows = online && !!foundry.follow && foundry.parts.includes('maps'),
    picture = useSmallPicture(sceneMapFor(campaign, session.id, shown.scene), 1200, 360, true);

  const screen = useRef<HTMLDivElement>(null),
    middle = useRef<HTMLElement>(null),
    find = useRef<HTMLInputElement>(null),
    // What the page being closed was opened from, for the way back to it.
    back = useRef<{ from: string; top: number } | null>(null),
    pressed = useRef(0);
  // Where the table is, for a trip nobody planned: what waits for them, and who has had the least of the night.
  const quiet = leastSpotlit(party, counts),
    here: Here = {
      scene: at,
      title: at ? titleOf(at) : '',
      next:
        (next || (whole ? undefined : pages.find((p) => p.scene === at && !p.trip)))?.title || '',
      now: days,
      quiet: quiet.length < party.length ? quiet[0]?.name : undefined,
    },
    trip = trips.find((d) => d.id === shown.trip);
  const showing = open ? room + JSON.stringify(open) : room || (before ? 'before' : shown.scene);
  // A new page is read from its top. Closing one comes back to what was pressed to open it.
  useLayoutEffect(() => {
    const el = middle.current,
      to = back.current;
    back.current = null;
    if (!el) return;
    el.scrollTop = to?.top || 0;
    const from =
      to?.from && screen.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(to.from)}"]`);
    (from || el.querySelector<HTMLElement>('h2'))?.focus({ preventScroll: true });
  }, [showing]);
  useEffect(() => {
    if (!panel) return;
    if (panel === 'mark') screen.current?.querySelector<HTMLElement>('.mark-panel input')?.focus();
    const away = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest('[data-panel], .modal'))) setPanel('');
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [panel]);

  const toggle = (p: Panel) => setPanel(panel === p ? '' : p);
  // Closes the panel something was picked from, then does it.
  const leaving = (run: () => void) => () => {
    setPanel('');
    run();
  };
  function openPage(page: PlayPage, from = '') {
    setPanel('');
    place.openPage(page, room, from, middle.current?.scrollTop);
  }
  const openCard = (id: string, from = '', sessionId?: string) =>
    openPage({ kind: 'card', id: playById(cards, id)?.id || id, sessionId }, from);
  function closeRoom() {
    if (desk.helpOpen) desk.setHelpOpen(false);
    else if (room) setTab('Notes');
  }
  function close() {
    if (open) back.current = place.closePage(room) || null;
    else closeRoom();
  }
  function read(scene: string) {
    setPanel('');
    closeRoom();
    place.lookAt(scene === at ? '' : scene);
  }
  // Until the game runs the screen is only open to look at, and the first press of the big button starts it. Taking that
  // press back stops it again.
  const restAgain = () => !live && desk.setGame('open');
  function goOn() {
    startGame(false);
    offerUndo(whole ? 'The game is on.' : 'Carrying on with ' + titleOf(at) + '.', {
      back: restAgain,
    });
  }
  // Moves the campaign's day on, or back. What that says, and the way back from it, go with whatever moved it.
  function dayTo(to: GameTime, page?: (typeof pages)[number]) {
    const was = memory.days,
      move = (c: typeof campaign) => {
        const moved = setTime(withDays(c, memoryOf(c).days || days), to, session.id);
        // What the new scene itself brings needs no reminder.
        return dueNow(moved)
          .filter((d) => page && isScene(d, page))
          .reduce((next, d) => tickOff(next, d.id, session.id), moved);
      };
    update(move);
    return {
      said: 'It’s ' + timeName(to) + '.' + curly(dueSaid(newlyDue(move(campaign), days))),
      back: () => update((c) => withDays(c, was)),
    };
  }
  // Moves the table to a scene and, with Foundry following, the players' map: the one thing here the players notice.
  // A scene that says when it happens moves the day on too.
  function take(scene: string) {
    const map = follows && sceneMapFor(campaign, session.id, scene),
      page = pages.find((p) => p.scene === scene),
      // Setting off on a trip is written down: nothing in the plan says it happened.
      off = page?.trip && !visits.some((v) => v.scene === scene) && newStamp(),
      // A scene from an earlier session counts its days from there.
      time =
        page && dated && !page.kept && sceneTime(page.where, days, sessionStart(days, session.id)),
      day = time ? dayTo(time, page) : null;
    setPanel('');
    closeRoom();
    place.lookAt('');
    if (!live) startGame(false);
    if (off) update((c) => jotDown(c, setOffText(page!.trip!), session.id, off, 'Exploration'));
    setNow(scene);
    offerUndo(
      (map ? 'Players now see ' : 'Now playing: ') +
        titleOf(scene) +
        '.' +
        (day ? ' ' + day.said : ''),
      {
        back: () => {
          takeBackScene(session.id, whole && at === WHOLE ? '' : at, visits);
          day?.back();
          if (off) update((c) => takeBack(c, off).campaign);
          restAgain();
        },
      },
    );
  }
  const setOffText = (id: string) => {
    const to = trips.find((d) => d.id === id)?.to || '';
    return /^home$/i.test(to) ? 'They set off for home.' : 'They set off for ' + to + '.';
  };
  // Makes the trip a scene and opens it to read. Asked for again before it is played, the one already made opens.
  function setOff(asked: Asked) {
    const made = trips.find(
      (d) =>
        d.to.toLowerCase() === asked.place.toLowerCase() &&
        !visits.some((v) => v.scene === d.title),
    );
    if (made) return read(made.title);
    const d = makeTrip(campaign, session, asked, here, scenes);
    update((c) => saveDetour(c, d));
    setPanel('');
    closeRoom();
    place.lookAt(d.title);
    offerUndo('“' + d.title + '” is ready to read. The table hasn’t moved.', {
      back: () => {
        update((c) => dropDetour(c, d.id));
        place.lookAt('');
      },
    });
  }
  const changeTrip = (said: string, to: Detour, was: Detour) => {
    update((c) => saveDetour(c, to));
    setSays((all) => ({ ...all, [to.title]: 0 }));
    offerUndo(said, { back: () => update((c) => saveDetour(c, was)) });
  };
  function otherWay(d: Detour) {
    const to = otherTrouble(campaign, session, d, here);
    changeTrip('Something else is in the way now.', to, d);
  }
  // What Claude is told about a scene when it writes something for it.
  const sceneFor = (scene: string) => {
    const page = pages.find((p) => p.scene === scene);
    return page && { currentScene: { title: page.title, notes: page.text.slice(0, 12000) } };
  };
  async function claudeTrip(d: Detour) {
    const reply = await desk.generate<TripReply>('trip', tripPrompt(campaign, d, here), {
        ...sceneFor(d.from),
      }),
      // It may have been changed since, or taken out.
      now = desk.asItIs(campaign),
      still = memoryOf(now).detours?.find((x) => x.id === d.id);
    if (reply && still)
      changeTrip(
        'Claude wrote this one. Read it through before you use it.',
        tripFromClaude(now, session, still, here, reply),
        still,
      );
  }
  // Somebody nobody planned: in the wiki and in the scene on show at once, and open to read.
  function meet(who = '') {
    const page = pageFor(session, makePerson(campaign, session, who), shown.title);
    update((c) => addPerson(c, page, session.id, shown.scene));
    openPage({ kind: 'person', id: page.id });
    offerUndo(page.title + ' is in this scene, and in your wiki.', {
      back: () => {
        update((c) => dropPerson(c, page.id));
        place.lookAt(look);
      },
    });
  }
  const changeThem = (id: string, to: Made) => update((c) => changePerson(c, id, to));
  async function claudePerson(id: string, made: Made) {
    const at = guestsOf(campaign, session.id).find((g) => g.page.id === id)?.guest.scene,
      reply = await desk.generate<PersonReply>('person', personPrompt(made), {
        ...sceneFor(at || shown.scene),
        namesTaken: namesTaken(campaign).filter((n) => n !== made.name),
        rumoursTonight: rumours(session),
      }),
      now = desk.asItIs(campaign),
      was = memoryOf(now).pages.find((p) => p.id === id);
    if (!reply || !was) return;
    update((c) => changePerson(c, id, personFromClaude(now, id, personOn(was), reply), true));
    offerUndo('Claude wrote them for this scene.', {
      back: () =>
        update((c) => {
          const m = memoryOf(c);
          return { ...c, memory: { ...m, pages: m.pages.map((p) => (p.id === id ? was : p)) } };
        }),
    });
  }
  function sendAway(id: string) {
    const page = memory.pages.find((p) => p.id === id),
      guest = memory.guests?.find((g) => g.id === id);
    if (!page || !guest) return;
    close();
    update((c) => dropPerson(c, id));
    offerUndo('Taken out: ' + page.title + '.', {
      back: () => update((c) => addPerson(c, page, guest.sessionId, guest.scene)),
    });
  }
  function dropTrip(d: Detour) {
    const was = memory.detours,
      left = visits.filter((v) => v.scene !== d.title);
    // The table goes back to where it set off from.
    if (at === d.title) takeBackScene(session.id, d.from === WHOLE ? '' : d.from, left);
    place.lookAt('');
    update((c) => dropDetour(c, d.id));
    offerUndo('Taken out: ' + d.title + '.', {
      back: () => {
        update((c) => ({ ...c, memory: { ...memoryOf(c), detours: was } }));
        if (at === d.title) takeBackScene(session.id, d.title, visits);
        else place.lookAt(d.title);
      },
    });
  }
  const endNight = end ? () => openPage({ kind: 'end' }) : leaving(wrapUp),
    go =
      open?.kind === 'end'
        ? { small: 'When everyone has gone', big: 'Wrap up the session', run: wrapUp }
        : look
          ? {
              small: started ? 'Take everyone to' : 'Start with',
              big: shown.title,
              run: () => take(look),
            }
          : !live && started
            ? {
                small: whole ? 'When everyone is ready' : 'Carry on with',
                big: !whole
                  ? titleOf(at)
                  : underWay(campaign, session)
                    ? 'Carry on'
                    : 'Start the game',
                run: goOn,
              }
            : next
              ? {
                  small: !started
                    ? 'Start with'
                    : whole
                      ? 'Back to'
                      : next.optional
                        ? 'Next scene, if you want it'
                        : 'Next scene',
                  big: next.title,
                  run: () => take(next.scene),
                }
              : {
                  small: whole ? 'When you’re done' : 'That was the last scene',
                  big: 'End the night',
                  run: endNight,
                };
  function moveOn(press: { timeStamp: number }) {
    // A second press right after the first is a slip of the hand.
    if (press.timeStamp - pressed.current < 700) return;
    pressed.current = press.timeStamp;
    go.run();
  }

  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || document.querySelector('.modal, dialog[open]')) return;
    if (e.key === 'Escape') {
      const recorder = screen.current?.querySelector<HTMLDetailsElement>('.recorder-tile[open]');
      if (recorder) {
        recorder.open = false;
        recorder.querySelector('summary')?.focus();
      } else if (panel) {
        screen.current
          ?.querySelector<HTMLElement>(
            '[data-panel] > [aria-expanded=true], [data-panel][aria-expanded=true]',
          )
          ?.focus();
        setPanel('');
      } else if (open || room) close();
      else if (look) place.lookAt('');
      else return;
      e.preventDefault();
      return;
    }
    const t = e.target instanceof HTMLElement ? e.target : null,
      typing =
        !!t?.isContentEditable ||
        !!t?.matches('textarea, select, input:not([type=checkbox], [type=radio])');
    if (typing || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === '/') find.current?.focus();
    else if (e.key.toLowerCase() === 'n') moveOn(e);
    else if (e.key.toLowerCase() === 'b' && live && !look) toggle('pull');
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const press = (e: KeyboardEvent) => key(e);
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  // What the night's record says already happened. Two choices can share a card: each is known by its own line then.
  const tonight = campaign.events.filter((e) => e.sessionId === session.id),
    lines = new Set(
      shown.groups.flatMap((g) => g.items.map((c) => doings(shown, c, cards).did.text)),
    );
  function choiceDone(choice: Choice, page = shown) {
    const { did } = doings(page, choice, cards);
    return when(
      (
        tonight.findLast((e) => e.text === did.text) ||
        tonight.findLast((e) => did.play && e.branchId === did.play.id && !lines.has(e.text))
      )?.date,
    );
  }
  const cardDone = (id: string) => when(campaign.events.findLast((e) => e.branchId === id)?.date),
    known = (fact: Fact) => campaign.events.some((e) => e.text === learntText(fact));
  function learn(fact: Fact) {
    const text = learntText(fact),
      told = campaign.events.filter((e) => e.text === text);
    if (!told.length) return jot(text);
    update((c) => ({ ...c, events: c.events.filter((e) => e.text !== text) }));
    offerUndo('Taken off the record: ' + fact.label.replace(/[.!?]$/, '') + '.', {
      back: () => update((c) => ({ ...c, events: [...c.events, ...told] })),
    });
  }

  // A card the notes link to opens over them, like any other card.
  const plays: PlayLinks = {
      open: null,
      toggle: (link) => openCard(link.split('#')[0]),
      render: () => null,
    },
    others = [
      ...shown.ready.flatMap((id) => cards.find((c) => c.id === id) || []),
      ...otherCards(shown, session.branches),
    ],
    people = before ? tablePeople(session.plan) : shown.here,
    sceneName = before ? 'Last time' : shown.title;

  function middlePage() {
    if (open) {
      const page = 'scene' in open ? pages.find((p) => p.scene === open.scene) : undefined;
      switch (open.kind) {
        case 'card': {
          const card =
            cards.find((c) => c.id === open.id) ||
            campaign.sessions.flatMap((s) => s.branches).find((c) => c.id === open.id);
          return card ? (
            <CardPage
              play={card}
              sessionId={open.sessionId}
              done={cardDone(card.id)}
              onClose={close}
            />
          ) : (
            <Gone />
          );
        }
        case 'choice': {
          const choice = page?.groups[open.group]?.items[open.item];
          return page && choice ? (
            <ChoicePage
              page={page}
              choice={choice}
              cards={cards}
              done={choiceDone(choice, page)}
              onCard={openCard}
              onClose={close}
            />
          ) : (
            <Gone />
          );
        }
        case 'fact': {
          const fact = page?.facts[open.at];
          return fact ? (
            <FactPage
              fact={fact}
              play={cards.find((c) => c.id === fact.play)}
              known={known(fact)}
              onLearn={() => learn(fact)}
              onCard={openCard}
              onClose={close}
            />
          ) : (
            <Gone />
          );
        }
        case 'note': {
          const note =
            page && open.at < 0
              ? { title: 'Where and why', text: page.where }
              : page?.notes[open.at];
          return note ? <NotePage note={note} plays={plays} /> : <Gone />;
        }
        case 'person': {
          const person = memory.pages.find((p) => p.id === open.id);
          return person ? (
            <PersonPage
              page={person}
              busy={!!desk.busy}
              onAgain={(part) =>
                changeThem(person.id, again(campaign, session, personOn(person), part))
              }
              onClaude={desk.ai ? () => void claudePerson(person.id, personOn(person)) : undefined}
              onWho={(who) => changeThem(person.id, { ...personOn(person), who: roleOf(who) })}
              onWiki={() => desk.showReference(person.id)}
              onDrop={() => sendAway(person.id)}
              onClose={close}
            />
          ) : (
            <Gone />
          );
        }
        case 'notes':
          return <WholePlan scene={before ? '' : shown.scene} />;
        case 'nearby':
          return <NearbyPage plays={plays} />;
        case 'end':
          return <EndPage text={end} plays={plays} />;
      }
    }
    if (room) return <Room room={room} scene={shown.scene} onClose={close} />;
    if (opening && (before || open))
      return <OpeningPage campaign={campaign} opening={opening} plays={plays} onCard={openCard} />;
    return (
      <SceneView
        page={shown}
        tools={
          trip && (
            <TripTools
              trip={trip}
              busy={!!desk.busy}
              onOther={() => otherWay(trip)}
              onClaude={desk.ai ? () => void claudeTrip(trip) : undefined}
              onDrop={() => dropTrip(trip)}
            />
          )
        }
        picture={picture}
        cards={others.slice(0, CARDS)}
        more={others.length > CARDS}
        isDone={(c) => choiceDone(c) !== null}
        isRecorded={(p) => cardDone(p.id) !== null}
        say={says[shown.scene] || 0}
        onSay={(i) => setSays({ ...says, [shown.scene]: i })}
        onOpen={openPage}
        onCard={openCard}
        onAllCards={leaving(() => setTab('Paths'))}
        plays={plays}
      />
    );
  }

  const menu = [
    {
      title: 'Tonight',
      items: [
        { label: 'All tonight’s cards', run: leaving(() => setTab('Paths')) },
        ...(sessionEncounters(pb, session.id).length
          ? [{ label: 'Tonight’s fights', run: leaving(() => setTab('Combat')) }]
          : []),
        { label: 'Everything recorded', run: leaving(() => setTab('Table log')) },
        { label: 'Record what happened', run: leaving(() => desk.record()) },
        { label: 'They’re going somewhere else', run: () => setPanel('trip') },
        ...(opening ? [{ label: 'Last time', run: () => openPage({ kind: 'last-time' }) }] : []),
        { label: 'Table card, pins and rules', run: () => openPage({ kind: 'nearby' }) },
        { label: 'Quick help', run: leaving(() => desk.setHelpOpen(true)) },
        { label: 'Dice', run: leaving(() => setModal('dice')) },
        {
          label: 'Edit session plan',
          run: leaving(() => {
            desk.setPlanTitle(session.title);
            desk.setDraft(session.plan);
            setModal('plan');
          }),
        },
        ...(desk.deskCard ? [{ label: 'Print table card', run: leaving(print) }] : []),
      ],
    },
    {
      title: 'The rest of Waypoint',
      items: desk.areas.map((a) =>
        a.label === 'Session'
          ? { label: 'Prep', run: leaving(() => desk.setView('Foresight')) }
          : { label: a.label, run: leaving(() => desk.setView(a.views[0].view)) },
      ),
    },
    {
      title: 'The game',
      items: [
        {
          label: 'End the night',
          detail: end ? 'The closing question, then the wrap-up' : 'Opens the wrap-up',
          run: endNight,
        },
        live
          ? {
              label: 'Leave the game for now',
              detail: 'The clock stops until you come back',
              run: leaving(leaveGame),
            }
          : {
              label: 'Close the Play screen',
              detail: 'Back to the rest of Waypoint',
              run: leaving(leaveGame),
            },
        {
          label: 'Use the old Run screen',
          detail: 'It has a button to come back here',
          run: leaving(() => desk.setRunScreen('classic')),
        },
      ],
    },
  ];
  return (
    <div className="play-screen" ref={screen}>
      <header className="stage-top">
        <NightMenu
          campaign={campaign}
          session={session}
          open={panel === 'menu'}
          onToggle={() => toggle('menu')}
          groups={menu}
        />
        <PlayersSee
          campaign={campaign}
          session={session}
          scene={at}
          open={panel === 'players'}
          onToggle={() => toggle('players')}
          update={update}
          fail={desk.setError}
        />
        <FindBox
          input={find}
          scene={at || shown.scene}
          pages={pages}
          onScene={read}
          onCard={(id, sessionId) => openCard(id, '', sessionId)}
          onTrip={setOff}
          onPerson={meet}
        />
        <div className="recorder-slot" ref={setRecorderSlot} />
        <NightDay
          campaign={campaign}
          session={session}
          days={days}
          known={dated}
          open={panel === 'day'}
          onToggle={() => toggle('day')}
          onTime={(to) => {
            const { said, back } = dayTo(to);
            offerUndo(said, { back });
          }}
        />
        <NightClock
          session={session}
          scene={at}
          open={panel === 'clock'}
          onToggle={() => toggle('clock')}
          onStart={live ? undefined : () => startGame(false)}
        />
      </header>
      <div className="stage-list">
        <SceneList
          campaign={campaign}
          session={session}
          pages={pages}
          states={states}
          reading={before ? null : shown.scene}
          onRead={read}
        />
        <div className="stage-moves">
          <button
            type="button"
            className="stage-plain"
            data-panel
            aria-expanded={panel === 'trip'}
            title="They’re going somewhere the plan says nothing about"
            onClick={() => toggle('trip')}
          >
            <Footprints size={18} aria-hidden="true" />
            Going elsewhere
          </button>
          <button
            type="button"
            className="stage-plain"
            data-panel
            aria-expanded={panel === 'mark'}
            onClick={() => toggle('mark')}
          >
            <MapPin size={18} aria-hidden="true" />
            Mark a moment
          </button>
        </div>
        <SoFar
          lines={soFar(campaign, session, pages, visits)}
          onEdit={desk.openOutcome}
          onPerson={(id) => openPage({ kind: 'person', id })}
          onAll={leaving(() => setTab('Table log'))}
        />
      </div>
      <OpenCard.Provider value={openCard}>
        <main className="stage-mid" ref={middle} tabIndex={-1} aria-label={sceneName}>
          {desk.error && (
            <div className="alert" role="alert">
              <span>{desk.error}</span>
              <button type="button" aria-label="Dismiss error" onClick={() => desk.setError('')}>
                <X size={16} />
              </button>
            </div>
          )}
          {open || room ? (
            <BackTo to={open && room ? rooms[room] : curly(sceneName)} onClick={close} />
          ) : (
            <>
              <LeftOpen
                key={session.id}
                campaign={campaign}
                session={session}
                onWrapUp={wrapUp}
                onGoOn={desk.carryOn}
              />
              <MissedPlays
                title={'Did any of these happen in ' + curly(titleOf(missed.scene)) + '?'}
                plays={missed.plays}
                label={(p) => curly(cardChoice(p).label)}
                onRecord={(p) => desk.quickRecord(p as Branch)}
                onDone={missed.done}
              />
            </>
          )}
          <div className="stage-page" key={showing}>
            {middlePage()}
          </div>
        </main>
        {/* A new scene's people are read from the top. */}
        <aside
          className="stage-side"
          key={before ? 'tonight' : shown.scene}
          aria-label="Who is here"
        >
          <Cast
            // Somebody made up a moment ago is the one shown in full.
            key={people[0]?.page}
            campaign={campaign}
            title={before ? 'Tonight’s people' : 'Who’s here'}
            people={people}
            onMake={() => meet()}
            onChange={(id, from) => openPage({ kind: 'person', id }, from)}
          />
          {!before && shown.facts.length > 0 && (
            <Learn
              scene={shown.scene}
              facts={shown.facts}
              known={known}
              onLearn={learn}
              onOpen={openPage}
              onCard={openCard}
            />
          )}
          <Party party={party} counts={counts} onLight={light} />
        </aside>
      </OpenCard.Provider>
      {/* Always here, so Alt and a number marks a moment from anywhere. */}
      <div className="stage-panel mark-panel" data-panel hidden={panel !== 'mark'}>
        <TableMarkers
          campaign={campaign}
          sessionId={session.id}
          update={update}
          onMakePage={(seed) => {
            desk.setSeedPage(draftPage(seed));
            desk.setView('World wiki');
          }}
          onMark={(m) => {
            // A heavy moment opens the card that says how to hold it.
            setPanel(m.kind === 'Heavy moment' ? 'mark' : '');
            offerUndo('Marked: ' + m.kind + '.', {
              back: () => update((c) => ({ ...c, memory: removeTableMarker(memoryOf(c), m.id) })),
            });
          }}
          compact
        />
      </div>
      {panel === 'trip' && <TripPanel party={party} onMake={setOff} />}
      {panel === 'pull' && (
        <PullPanel page={shown} plan={session.plan} party={party} counts={counts} />
      )}
      <BottomBar
        ahead={!!look}
        back={look ? (started ? 'Back to now' : 'Back') : live ? '' : 'The rest of Waypoint'}
        onBack={() => (look ? place.lookAt('') : leaveGame())}
        pulling={panel === 'pull'}
        onPull={() => toggle('pull')}
        notes={!session.plan.trim() ? '' : open?.kind === 'notes' ? 'open' : 'closed'}
        onNotes={() => (open?.kind === 'notes' ? close() : openPage({ kind: 'notes' }, 'notes'))}
        skip={after && !look && open?.kind !== 'end' ? titleOf(after) : ''}
        onSkip={() => take(after)}
        go={go}
        onGo={moveOn}
      >
        {look ? (
          <>
            <b>You’re reading ahead.</b>{' '}
            {started
              ? (follows ? 'Players still see ' : 'The table is still in ') +
                curly(titleOf(at)) +
                '.'
              : 'Nothing has started yet.'}
          </>
        ) : !live && open?.kind !== 'end' ? (
          <>
            <b>The game isn’t running.</b> Look around. The clock and your players wait for the big
            button.
          </>
        ) : !started ? (
          'Nothing has started yet. Press a scene to read it first.'
        ) : (
          shown.ends && (
            <>
              <b>It ends:</b> {curly(wordsOnly(shown.ends))}
            </>
          )
        )}
      </BottomBar>
      {printing && (
        <div className="table-card-print">
          <BookText text={desk.deskCard} />
        </div>
      )}
    </div>
  );
}
const Gone = () => (
  <article className="card-page">
    <h2 tabIndex={-1}>This isn’t in the plan any more</h2>
    <p>The session’s plan has changed since it was opened.</p>
  </article>
);
