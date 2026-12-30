import { ArrowRight, BookOpen, Check, Lock, Sparkles, Swords } from 'lucide-react';
import BookText from '../../components/book-text';
import type { PlayLinks } from '../../components/book-text-render';
import { useCampaignLinks } from '../../components/campaign-links';
import { EffectChips, TollWeight } from '../../components/play-card';
import SceneText from '../../components/scene-text';
import { useEffect, useEffectEvent, type ReactNode } from 'react';
import { playFights, sessionEncounters } from '../../lib/combat';
import { curly } from '../../lib/curly';
import { blockers, isPossible, ringsBell, type Play } from '../../lib/playbook';
import {
  didWords,
  doings,
  fightSent,
  type Choice,
  type Fact,
  type SceneNote,
  type ScenePage,
} from '../../lib/scene-page';
import { useDeskContext } from '../use-desk';
import { Act, Paragraphs, SayBox, timeText } from './parts';

// What is open over a scene: a prepared card, something the party might do, a fact they can learn, or a note.

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Everything a prepared card holds, the words to say first.
function CardBody({ play }: { play: Play }) {
  const { memory } = useDeskContext(),
    links = useCampaignLinks(),
    pb = memory.playbook,
    blocked = pb ? blockers(pb, play.when) : [];
  // Opening a card lets the next scene ask about it, if it is never recorded.
  const opened = useEffectEvent(() => links?.onPlayOpen?.(play.id));
  useEffect(() => opened(), [play.id]);
  const aside: [string, string | undefined][] = [
    ['What changes', play.consequence],
    ['2024 rules', play.rules],
    ['If things go sideways', play.fallback],
    ['Down the line', play.later],
    ['Why they might', play.why],
    ['You’ll see it coming', play.tells],
  ];
  return (
    <>
      {blocked.length > 0 && (
        <p className="stage-note">
          <Lock size={17} aria-hidden="true" />
          Not possible now: {blocked.join('; ')}.
        </p>
      )}
      {play.readAloud && <SayBox text={play.readAloud} />}
      {play.response && (
        <section>
          <h3>What happens</h3>
          <Paragraphs text={play.response} />
        </section>
      )}
      <EffectChips pb={pb} play={play} />
      {pb && ringsBell(play) && <TollWeight pb={pb} />}
      <div className="card-aside">
        {aside.map(
          ([title, text]) =>
            text && (
              <section key={title}>
                <h3>{title}</h3>
                <Paragraphs text={text} />
              </section>
            ),
        )}
      </div>
    </>
  );
}
// The fights a card leads to, each ready to run.
function useCardFights(play: Play | undefined) {
  const { campaign, memory } = useDeskContext(),
    home =
      play && campaign.sessions.find((s) => s.branches.some((branch) => branch.id === play.id));
  return play && home
    ? playFights(play, sessionEncounters(memory.playbook, home.id), memory.playbook)
    : [];
}
// The fight some words of a scene send to: its id, '' for one they don't name, undefined for none.
function useFightSent(text: string, about: string) {
  const { memory, session } = useDeskContext(),
    pb = memory.playbook;
  return fightSent(text, about, sessionEncounters(pb, session.id), pb);
}
const Foot = ({ children }: { children: ReactNode }) => <div className="stage-do">{children}</div>;
function FightButton({ id, playId }: { id: string; playId?: string }) {
  const { openFight, setTab } = useDeskContext();
  return (
    <button
      type="button"
      className="stage-main fight"
      onClick={() => (id ? openFight(id, playId) : setTab('Combat'))}
    >
      <Swords size={18} aria-hidden="true" />
      {id ? 'Start the fight' : 'Tonight’s fights'}
    </button>
  );
}

// A card opened by itself, or as what a choice leads to. `did` is what "They did this" records, when it is more exact
// than the card's title.
function Doing({
  play,
  sessionId,
  did,
  fight,
  related,
  done,
  onClose,
}: {
  play?: Play;
  sessionId?: string;
  did?: string;
  // The fight it leads to; '' when the notes don't say which.
  fight?: string;
  // The card offered beside it, which may be this in other words ("say yes" and "They carry Old Garrow's lamp").
  related?: Play;
  // When it was recorded, if it was.
  done: number | null;
  onClose: () => void;
}) {
  const { memory, quickRecord, jot, played, record, coachPrompt } = useDeskContext(),
    links = useCampaignLinks(),
    fights = useCardFights(play),
    blocked = !!play && !!memory.playbook && blockers(memory.playbook, play.when).length > 0,
    tracked = !!play && !!(play.effects?.length || play.standing?.length || play.later),
    start = fight || fights[0]?.id || fight;
  function didIt() {
    // Recorded already, or not possible as the world stands: the DM says what happened.
    if (done !== null || blocked) {
      if (play) played(play, sessionId);
      else record();
      return;
    }
    if (play) quickRecord(play, sessionId, did);
    else if (did) {
      jot(did, start === undefined ? undefined : 'Combat');
      // Its words change nothing in the world, so the next scene asks whether the card happened too.
      if (related && isPossible(memory.playbook, related)) links?.onPlayOpen?.(related.id);
    }
    onClose();
  }
  return (
    <Foot>
      {start !== undefined && <FightButton id={start} playId={play?.id} />}
      <button
        type="button"
        className={start === undefined ? 'stage-main' : 'stage-plain'}
        onClick={didIt}
      >
        <Check size={18} aria-hidden="true" />
        {done !== null ? 'Add another outcome' : 'They did this'}
      </button>
      {tracked && done === null && !blocked && (
        <button
          type="button"
          className="stage-plain"
          title="See its world changes and choose which to keep before you record it"
          onClick={() => played(play!, sessionId)}
        >
          Review first
        </button>
      )}
      {play && (
        <button
          type="button"
          className="stage-plain"
          title="Fits the card to what they actually did. Uses Claude."
          onClick={() =>
            coachPrompt(
              `Help me respond to this possible choice: ${play.title}.\nPrepared response: ${play.response}\nPlayers actually said or did: \nTreat this as hypothetical until I record an outcome.`,
            )
          }
        >
          <Sparkles size={16} aria-hidden="true" />
          Adapt it
        </button>
      )}
      <button type="button" className="stage-plain" onClick={onClose}>
        Close
      </button>
      {done !== null && <span className="stage-done">Recorded at {timeText(done)}</span>}
    </Foot>
  );
}
export function CardPage({
  play,
  sessionId,
  done,
  onClose,
}: {
  play: Play;
  sessionId?: string;
  done: number | null;
  onClose: () => void;
}) {
  return (
    <article className="card-page">
      <h2 tabIndex={-1}>{curly(capital(play.title))}</h2>
      <CardBody play={play} />
      <Doing play={play} sessionId={sessionId} done={done} onClose={onClose} />
    </article>
  );
}
// Something the party did, from its scene: the scene's own words about it, then its card when the card is about that.
export function ChoicePage({
  page,
  choice,
  cards,
  done,
  onCard,
  onClose,
}: {
  page: ScenePage;
  choice: Choice;
  cards: readonly Play[];
  done: number | null;
  onCard: (id: string, from: string) => void;
  onClose: () => void;
}) {
  const { did, card } = doings(page, choice, cards),
    play = did.play,
    sent = useFightSent(choice.text + ' ' + choice.then, choice.label + ' ' + page.title);
  return (
    <article className="card-page">
      <h2 tabIndex={-1}>
        {curly(
          play && did.text.startsWith(play.title) ? capital(play.title) : didWords(page, choice),
        )}
      </h2>
      {choice.text && (
        <p>
          <SceneText text={capital(choice.text)} />
        </p>
      )}
      {choice.says.map((s, i) => (
        <SayBox key={i} text={s.text} note={s.note} />
      ))}
      {choice.then && (
        <p>
          <SceneText text={choice.then} />
        </p>
      )}
      {play && <CardBody play={play} />}
      {card?.play && <Related play={card.play} onCard={onCard} />}
      <Doing
        play={play}
        did={did.text}
        fight={choice.fight || sent}
        related={card?.play}
        done={done}
        onClose={onClose}
      />
    </article>
  );
}
const Related = ({ play, onCard }: { play: Play; onCard: (id: string, from: string) => void }) => (
  <section>
    <h3>Related card</h3>
    <div className="acts">
      <Act
        from={'card:' + play.id}
        label={curly(capital(play.title))}
        onClick={() => onCard(play.id, 'card:' + play.id)}
      />
    </div>
  </section>
);
export function FactPage({
  fact,
  play,
  known,
  onLearn,
  onCard,
  onClose,
}: {
  fact: Fact;
  play?: Play;
  known: boolean;
  onLearn: () => void;
  onCard: (id: string, from: string) => void;
  onClose: () => void;
}) {
  return (
    <article className="card-page">
      <h2 tabIndex={-1}>{curly(fact.label)}</h2>
      {fact.dc && (
        <p className="stage-note">
          <BookOpen size={17} aria-hidden="true" />
          {fact.dc}
        </p>
      )}
      <Paragraphs text={fact.text} />
      {play && <Related play={play} onCard={onCard} />}
      <Foot>
        <button
          type="button"
          className={known ? 'stage-plain' : 'stage-main'}
          onClick={() => {
            onLearn();
            onClose();
          }}
        >
          {known ? <ArrowRight size={18} aria-hidden="true" /> : <Check size={18} />}
          {known ? 'They don’t know this after all' : 'They know this'}
        </button>
        <button type="button" className="stage-plain" onClick={onClose}>
          Close
        </button>
      </Foot>
    </article>
  );
}
// Lists and tables need the notes' own layout.
const laidOut = /^\s*(?:(?:[-*>#]|\d+\.) |\|)/m;
export function NotePage({ note, plays }: { note: SceneNote; plays: PlayLinks }) {
  const fight = useFightSent(note.text, note.title);
  return (
    <article className="card-page">
      <h2 tabIndex={-1}>{curly(note.title)}</h2>
      {laidOut.test(note.text) ? (
        <BookText text={note.text} plays={plays} linkEvery />
      ) : (
        <Paragraphs text={note.text} />
      )}
      {fight !== undefined && (
        <Foot>
          <FightButton id={fight} />
        </Foot>
      )}
    </article>
  );
}
