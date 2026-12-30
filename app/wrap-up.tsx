import { ArrowRight, CheckCircle2, Copy, Globe, Sparkles } from 'lucide-react';
import { useState } from 'react';
import MentionTextarea from '../components/mention-textarea';
import { asDraft, putRecap, sendManyToWiki } from '../components/player-site';
import SessionRewards from '../components/session-rewards';
import type { Session } from '../lib/campaign';
import { curly } from '../lib/curly';
import type { TaleReply } from '../lib/generation-contract';
import { isKept, setKept } from '../lib/kept-plays';
import { forgetOpened, useOpenedPlays } from '../lib/opened-plays';
import { asRecap, dueAfter, sentRecaps } from '../lib/player-site';
import { count } from '../lib/plural';
import { nightOf } from '../lib/recap';
import { savedScene, sceneVisits, type Visit } from '../lib/scene-now';
import { stopClock } from '../lib/session-clock';
import {
  closeNight,
  headings,
  keepLeft,
  leftOver,
  nightLines,
  recapOf,
  scenesPlayed,
  sceneTitle,
  setNight,
  taleContext,
  wholeNight,
  writeRecap,
} from '../lib/write-up';
import NightRecord from './night-record';
import { useNight } from './play/use-night';
import { useDeskContext } from './use-desk';

// Wrap up: the night as Waypoint wrote it down, for the DM to check, and what comes of it: where they are headed, the
// recap for the players, and what waits for next time. All of it is filled in already; closing the night is one press.

type Debrief = NonNullable<Session['debrief']>;
const clock = (iso: string) =>
  new Date(iso).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

function PlayersRecap({ visits }: { visits: readonly Visit[] }) {
  const { campaign, session, update, offerUndo, setNotice, setError, ai, busy, generate } =
      useDeskContext(),
    [sending, setSending] = useState(false),
    { made, text, written, stale } = recapOf(campaign, session, visits),
    sent = sentRecaps(campaign).find((r) => r.sessionId === session.id),
    now = asRecap(campaign, session.id, text),
    same = sent?.title === now.title && sent.body === now.body,
    site = { update, notify: setNotice, fail: setError };
  // Goes back to what the box said before.
  const swap = (to: string | null, said: string, from?: string) => {
    const { recap, base } = nightOf(campaign, session.id);
    update((c) => writeRecap(c, session, visits, to, from));
    offerUndo(said, { back: () => update((c) => setNight(c, session.id, { recap, base })) });
  };
  const copy = () =>
    void navigator.clipboard.writeText(text.trim()).then(
      () => setNotice('Recap copied. Paste it in your group chat.'),
      () => setError('Clipboard unavailable.'),
    );
  async function put(value: string | null) {
    setSending(true);
    try {
      await putRecap(campaign, session.id, value, site);
    } finally {
      setSending(false);
    }
  }
  async function tell() {
    const reply = await generate<TaleReply>('tale', made, {}, { context: taleContext(campaign) });
    if (reply?.recap)
      swap(reply.recap, 'Claude wrote it from the ticked lines. Read it through.', made);
  }
  return (
    <section className="players-recap" aria-label="Recap for your players">
      <h3>Recap for your players</h3>
      <p className="tiny muted">
        {written
          ? 'Your own version. It stays as you leave it.'
          : 'Written from the ticked lines. Change anything you like.'}{' '}
        Nothing goes out until you send it.
      </p>
      <textarea
        aria-label="Recap for your players"
        rows={9}
        maxLength={6000}
        value={text}
        readOnly={busy === 'tale'}
        placeholder="It writes itself from the ticked lines, once there are any."
        onChange={(e) => update((c) => writeRecap(c, session, visits, e.target.value))}
      />
      {written && made && text !== made && (
        <p className="recap-stale" role="status">
          {stale ? 'The list has changed since you wrote this.' : 'This isn’t the list’s version.'}{' '}
          <button
            type="button"
            className="text-button"
            disabled={busy === 'tale'}
            onClick={() => swap(null, 'Written again from the list.')}
          >
            Write it again from the list
          </button>
        </p>
      )}
      <div className="recap-acts">
        <button type="button" className="button" disabled={!text.trim()} onClick={copy}>
          <Copy size={15} aria-hidden="true" />
          Copy for the group chat
        </button>
        <button
          type="button"
          className="button"
          disabled={!text.trim() || sending || same}
          onClick={() => void put(text)}
        >
          <Globe size={15} aria-hidden="true" />
          {same
            ? 'On the player site'
            : sent
              ? 'Update the player site'
              : 'Put it on the player site'}
        </button>
        {ai && (
          <button
            type="button"
            className="button"
            disabled={!made || !!busy}
            onClick={() => void tell()}
          >
            <Sparkles size={15} aria-hidden="true" />
            {busy === 'tale' ? 'Claude is writing…' : 'Let Claude write it'}
          </button>
        )}
      </div>
      {sent && (
        <p className="tiny muted">
          In “The story so far” since {clock(sent.sentAt)}.{' '}
          <button
            type="button"
            className="text-button"
            disabled={sending}
            onClick={() => void put(null)}
          >
            Take it down
          </button>
        </p>
      )}
    </section>
  );
}

// The scenes nobody got to and the cards that didn't happen, kept for next time or not.
function KeepForLater({ played }: { played: readonly string[] }) {
  const { campaign, session, update } = useDeskContext(),
    { scenes, cards } = leftOver(campaign, session, useOpenedPlays(session.id), played);
  if (!scenes.length && !cards.length) return null;
  return (
    <div className="keep-later" role="group" aria-label="Keep for a later session">
      <h3>Didn’t get to</h3>
      <p className="tiny muted">
        Ticked ones wait for next session: a scene on its Play screen, a card at the top of Paths.
      </p>
      <ul>
        {scenes.map((g) => (
          <li key={g.scene || '-'}>
            <label className="check-label">
              <input
                type="checkbox"
                checked={g.keep}
                onChange={(e) => update((c) => keepLeft(c, session, g, e.target.checked))}
              />
              <span>
                {curly(sceneTitle(g.scene)) || 'Cards with no scene'}
                {g.plays.length > 0 && (
                  <small className="muted"> · {count(g.plays.length, 'card')}</small>
                )}
              </span>
            </label>
          </li>
        ))}
        {cards.map((p) => (
          <li key={p.id}>
            <label className="check-label">
              <input
                type="checkbox"
                checked={isKept(campaign, p.id)}
                onChange={(e) => update((c) => setKept(c, session.id, [p.id], e.target.checked))}
              />
              <span>
                {curly(p.title)}
                <small className="muted"> · opened, didn’t happen</small>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

// What the DM writes for themself. Folded until there is something in it: the night can be closed without it.
function OwnNotes({
  debrief,
  onWrite,
}: {
  debrief: Debrief;
  onWrite: (key: keyof Debrief, value: string) => void;
}) {
  const boxes = [
    [
      'remember',
      'What worked?',
      'The negotiation had everyone engaged. Give the quieter character room next time…',
    ],
    [
      'openQuestions',
      'Open questions and unfinished business',
      'Who hired the courier? What does the captain expect in return?',
    ],
    [
      'nextFocus',
      'What would make the next session great?',
      'A short exploration scene, a choice with a cost, and a chance to follow up on their bargain…',
    ],
  ] as const;
  const [open] = useState(() => boxes.some(([key]) => debrief[key].trim()));
  return (
    <details className="own-notes" open={open}>
      <summary>Notes for yourself</summary>
      <p className="tiny muted">Only you see these. They open your next session’s prep.</p>
      {boxes.map(([key, title, hint]) => (
        <label key={key}>
          {title}
          <MentionTextarea
            maxLength={3000}
            rows={3}
            value={debrief[key]}
            placeholder={hint}
            onChange={(e) => onWrite(key, e.target.value)}
          />
        </label>
      ))}
    </details>
  );
}

export default function WrapUp() {
  const {
      campaign,
      session,
      update,
      recordingActive,
      setModal,
      setView,
      setSessionId,
      setGame,
      setNotice,
      setError,
      error,
      undo,
    } = useDeskContext(),
    { pages, cards } = useNight(campaign, session),
    opened = useOpenedPlays(session.id),
    [sending, setSending] = useState(false);
  const now = savedScene(session.id),
    visits = wholeNight(
      campaign,
      session,
      pages.filter((p) => !p.trip && !p.kept).map((p) => p.scene),
      now,
      sceneVisits(session.id),
    ),
    // Where the table has been is kept on this computer; a night closed before has it written down.
    played = visits.length
      ? scenesPlayed(
          pages.map((p) => p.scene),
          now,
          visits,
        )
      : nightOf(campaign, session.id).scenes || [],
    lines = nightLines(campaign, session, visits),
    loved = lines.filter(
      (l) => l.event?.enjoyment === 'Loved it' || l.kind === 'Loved this',
    ).length,
    debrief: Debrief = {
      remember: '',
      openQuestions: '',
      nextFocus: '',
      ...session.debrief,
    },
    headed = debrief.headed || '',
    // Prepared player-wiki entries this session makes ready.
    wikiDue = dueAfter(campaign, session.id),
    after = campaign.sessions[campaign.sessions.findIndex((s) => s.id === session.id) + 1],
    next = after && 'Session ' + (campaign.sessions.indexOf(after) + 1);
  const write = (key: keyof Debrief, value: string) =>
    update((c) => ({
      ...c,
      sessions: c.sessions.map((s) =>
        s.id === session.id
          ? {
              ...s,
              debrief: {
                remember: '',
                openQuestions: '',
                nextFocus: '',
                ...s.debrief,
                [key]: value,
              },
            }
          : s,
      ),
    }));
  const leave = (to: Parameters<typeof setView>[0]) => {
    setModal('');
    setView(to);
  };
  async function sendDue() {
    setSending(true);
    try {
      await sendManyToWiki(campaign, wikiDue.map(asDraft), session.id, {
        update,
        notify: setNotice,
        fail: setError,
      });
    } finally {
      setSending(false);
    }
  }
  function finish() {
    // A night already closed is only looked at.
    if (!session.done) {
      update((c) => closeNight(c, session, opened, played));
      forgetOpened(session.id);
      // The game night ends before moving on.
      stopClock(session.id);
      setGame('');
      // A scene of the finished night has no way back; what was just recorded keeps its Undo.
      if (undo && 'back' in undo) setNotice('');
    }
    if (after) setSessionId(after.id);
    leave(after ? 'Foresight' : 'Next session');
  }
  return (
    <section className="wrap-up">
      <header className="wrap-head">
        <span className="eyebrow">WRAP UP</span>
        <h2 id="modal-title">The night, written up</h2>
        <p>
          {[
            played.length && count(played.length, 'scene') + ' played',
            lines.length && count(lines.length, 'thing') + ' written down',
            loved && loved + ' loved',
          ]
            .filter(Boolean)
            .join(' · ') || 'Check it, change what’s wrong, and close the night.'}
        </p>
        <div className="wrap-headed">
          <label>
            Where are they headed next?
            <input
              data-autofocus
              value={headed}
              maxLength={300}
              autoComplete="off"
              placeholder="Up the pass, to find the bell"
              onChange={(e) => write('headed', e.target.value)}
            />
          </label>
          {headings(campaign, session, played).map((t) => (
            <button
              type="button"
              key={t}
              className="night-chip"
              aria-pressed={headed === t}
              onClick={() => write('headed', headed === t ? '' : t)}
            >
              {curly(t)}
            </button>
          ))}
        </div>
      </header>
      <div className="wrap-columns">
        <div>
          <NightRecord pages={pages} cards={cards} visits={visits} played={played} />
          <SessionRewards
            campaign={campaign}
            session={session}
            update={update}
            notify={setNotice}
            fail={setError}
          />
        </div>
        <div>
          <PlayersRecap visits={visits} />
          <KeepForLater played={played} />
          {wikiDue.length > 0 && (
            <div className="info-box wiki-due">
              <p>
                <strong>
                  {count(wikiDue.length, 'player-wiki entry', 'player-wiki entries')} ready to send
                  after this session:
                </strong>{' '}
                {wikiDue.map((e) => e.title).join(', ')}.
              </p>
              <span className="wrap-ways">
                <button className="button small" disabled={sending} onClick={() => void sendDue()}>
                  {sending
                    ? 'Sending…'
                    : wikiDue.length > 1
                      ? 'Send all ' + wikiDue.length
                      : 'Send it'}
                </button>
                <button className="text-button" onClick={() => leave('Player site')}>
                  Open the player site
                </button>
              </span>
            </div>
          )}
          <OwnNotes key={session.id} debrief={debrief} onWrite={write} />
        </div>
      </div>
      <footer className="wrap-foot">
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        {recordingActive && (
          <p className="error-text" role="status">
            Stop the current recording before finishing this session.
          </p>
        )}
        <div className="modal-actions">
          <span className="wrap-ways">
            <button className="text-button" onClick={() => leave('Discoveries')}>
              Review discoveries
            </button>
            {!session.done && (
              <button className="text-button" onClick={() => leave('Next session')}>
                Plan ahead without closing the night
              </button>
            )}
          </span>
          <button
            className="button primary finish-session"
            disabled={recordingActive}
            onClick={finish}
          >
            {session.done ? <ArrowRight size={16} /> : <CheckCircle2 size={16} />}
            {next
              ? session.done
                ? 'Open ' + next
                : 'Close the night and prep ' + next
              : session.done
                ? 'Plan the next session'
                : 'Close the night and plan the next'}
          </button>
        </div>
      </footer>
    </section>
  );
}
