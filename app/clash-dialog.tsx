import { useState } from 'react';
import { ArrowRight, BookOpen, Check, Sparkles } from 'lucide-react';
import BookText from '../components/book-text';
import {
  aheadPrompt,
  aroundPrompt,
  itsFine,
  likeliestScene,
  moveScene,
  notFine,
  setFact,
  settling,
  unsetFact,
  type Conflict,
  type Place,
} from '../lib/conflicts';
import { curly } from '../lib/curly';
import { settleBargain } from '../lib/game-days';
import type { ClashReply } from '../lib/generation-contract';
import { addTableMarker, memoryOf, removeTableMarker } from '../lib/memory';
import { pageName } from '../lib/page-name';
import { flagLabel, valueLabel } from '../lib/playbook';
import { count } from '../lib/plural';
import { newStamp } from '../lib/record-play';
import { sceneNotes, sessionScenes } from '../lib/scene-now';
import { useDeskContext } from './use-desk';

// What was added that may clash with something later (lib/conflicts), one by one: what was recorded, what still counts on
// it, and the presses that put it right. Every one can be taken back, and none is needed.
export default function ClashDialog() {
  const {
      campaign,
      session,
      clashes,
      clashAll,
      update,
      offerUndo,
      setModal,
      closeDialog,
      ai,
      busy,
      error,
      generate,
    } = useDeskContext(),
    [notes, setNotes] = useState<Record<string, ClashReply['notes']>>({}),
    [kept, setKept] = useState<string[]>([]);
  const found = [
    ...clashes.fresh,
    ...(clashAll ? clashes.standing.filter((x) => !clashes.fresh.some((f) => f.id === x.id)) : []),
  ];
  async function ask(about: string, what: { prompt: string; extra: Record<string, unknown> }) {
    const reply = await generate<ClashReply>('clash', what.prompt, what.extra);
    if (reply) setNotes((n) => ({ ...n, [about]: reply.notes }));
  }
  // A note worth keeping waits with the session's follow-ups, for the next time the DM prepares.
  function keep(note: ClashReply['notes'][number]) {
    const id = crypto.randomUUID();
    update((c) => ({
      ...c,
      memory: addTableMarker(memoryOf(c), {
        id,
        sessionId: session.id,
        kind: 'Follow up',
        text: (note.title.replace(/[.:]$/, '') + ': ' + note.detail).slice(0, 500),
        created: new Date().toISOString(),
      }),
    }));
    setKept((k) => [...k, note.detail]);
    offerUndo('Kept with your follow-ups.', {
      back: () => {
        update((c) => ({ ...c, memory: removeTableMarker(memoryOf(c), id) }));
        setKept((k) => k.filter((x) => x !== note.detail));
      },
    });
  }
  const notesOn = (about: string) =>
    notes[about] && <Notes notes={notes[about]} kept={kept} onKeep={keep} />;
  return (
    <div className="clash-dialog">
      <span className="eyebrow">Nothing changes unless you press it</span>
      <h2 id="modal-title">May clash later</h2>
      {!found.length && (
        <p role="status">
          <Check size={16} aria-hidden="true" /> Nothing here clashes with what’s still to come.
        </p>
      )}
      {found.map((x) => (
        <Clash
          key={x.id}
          x={x}
          onAsk={
            ai && x.places.length
              ? () => void ask(x.id, aroundPrompt(campaign, x, session.id))
              : undefined
          }
        >
          {notesOn(x.id)}
        </Clash>
      ))}
      {notesOn('ahead')}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="modal-actions">
        {ai ? (
          <button
            type="button"
            className="button"
            disabled={!!busy}
            title="Reads what you added lately against the sessions still to come"
            onClick={() => void ask('ahead', aheadPrompt(campaign, found, session.id))}
          >
            <Sparkles size={14} aria-hidden="true" />
            Have Claude look for more
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="button primary"
          data-autofocus
          onClick={() => (busy ? setModal('') : closeDialog())}
        >
          Close
        </button>
      </div>
    </div>
  );
}

function Clash({
  x,
  onAsk,
  children,
}: {
  x: Conflict;
  onAsk?: () => void;
  children: React.ReactNode;
}) {
  const {
      campaign,
      session,
      live,
      update,
      offerUndo,
      setModal,
      setSessionId,
      setPlanTitle,
      setDraft,
      showReference,
      busy,
    } = useDeskContext(),
    { pages, playbook } = memoryOf(campaign),
    settled = x.set && settling(campaign, x),
    ahead = settled ? settled.opened.length + settled.closed.length : 0,
    lost = x.lost && campaign.sessions.find((s) => s.id === x.lost!.sessionId),
    [to, setTo] = useState(() => (lost ? likeliestScene(lost, x.lost!.scene) : '')),
    planned = campaign.sessions.find((s) => s.id === x.plan);
  function settle() {
    const stamp = newStamp();
    update((c) => setFact(c, x, stamp));
    offerUndo(`${flagLabel(playbook!, x.set!.flag)} is now “${x.set!.label}”.`, {
      back: () => update((c) => unsetFact(c, x, stamp)),
    });
  }
  function promise(status: 'Kept' | 'Broken') {
    update((c) => settleBargain(c, x.bargain!, status, session.id));
    offerUndo(`The promise is marked ${status.toLowerCase()}.`, {
      back: () => update((c) => settleBargain(c, x.bargain!, 'Open', session.id)),
    });
  }
  function move() {
    const { guests, detours, foundry } = memoryOf(campaign);
    update((c) => moveScene(c, x.lost!, to));
    offerUndo('Moved to ' + to.replace(/^Scene \d+:\s*/, '') + '.', {
      back: () =>
        update((c) => {
          const m = memoryOf(c);
          return {
            ...c,
            memory: {
              ...m,
              guests,
              detours,
              foundry: m.foundry && { ...m.foundry, sceneMaps: foundry?.sceneMaps },
            },
          };
        }),
    });
  }
  return (
    <article className="clash">
      <h3>{curly(x.title)}</h3>
      {x.why.length > 0 && (
        <ul className="clash-why">
          {x.why.map((w) => (
            <li key={w.text + w.when}>
              “{curly(w.text)}” {w.when && <small>{w.when}</small>}
            </li>
          ))}
        </ul>
      )}
      {x.plan && (
        <p className="clash-say">Waypoint opens the first one for both. Give one another name.</p>
      )}
      {x.places.length > 0 && <Places places={x.places} />}
      {x.answered.length > 0 && (
        <p className="clash-say">
          The guide already says what to do in{' '}
          {x.answered
            .map((id) => campaign.sessions.find((s) => s.id === id)?.title.split(':')[0])
            .join(', ')}
          .
        </p>
      )}
      {settled && settled.changes.length > 1 && (
        <ul className="clash-changes">
          {settled.changes.map((c) => (
            <li key={c.flag}>
              {curly(flagLabel(playbook!, c.flag))}: {valueLabel(playbook!, c.flag, c.from)}{' '}
              <ArrowRight size={12} aria-label="to" /> {valueLabel(playbook!, c.flag, c.to)}
            </li>
          ))}
        </ul>
      )}
      {settled && ahead > 0 && (
        <details className="clash-ahead">
          <summary>
            That{' '}
            {settled.closed.length
              ? 'closes ' +
                count(settled.closed.length, 'later card') +
                (settled.opened.length ? ' and opens ' + settled.opened.length : '')
              : 'opens ' + count(settled.opened.length, 'later card')}
          </summary>
          <ul>
            {[
              ...settled.closed.map((d) => ({ ...d, word: 'Closes' })),
              ...settled.opened.map((d) => ({ ...d, word: 'Opens' })),
            ].map((d) => (
              <li key={d.play.id}>
                <b>{d.word}</b> {curly(d.play.title)}{' '}
                <small>
                  {d.index < 0 ? 'Anytime' : campaign.sessions[d.index].title.split(':')[0]}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {children}
      <div className="clash-actions">
        {x.set && (
          <button type="button" className="button primary" onClick={settle}>
            Set it to “{curly(x.set.label)}”
          </button>
        )}
        {lost && (
          <>
            <label>
              Put them in
              <select value={to} onChange={(e) => setTo(e.target.value)}>
                {sessionScenes(lost).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="button primary" disabled={!to} onClick={move}>
              Move
            </button>
          </>
        )}
        {planned && (!live || planned.id === session.id) && (
          <button
            type="button"
            className="button primary"
            onClick={() => {
              setSessionId(planned.id);
              setPlanTitle(planned.title);
              setDraft(planned.plan);
              setModal('plan');
            }}
          >
            Open its notes
          </button>
        )}
        {x.bargain && (
          <>
            <button type="button" className="button" onClick={() => promise('Kept')}>
              Mark it kept
            </button>
            <button type="button" className="button" onClick={() => promise('Broken')}>
              Mark it broken
            </button>
          </>
        )}
        {onAsk && (
          <button type="button" className="button" disabled={!!busy} onClick={onAsk}>
            <Sparkles size={14} aria-hidden="true" />
            Ask Claude for a way round it
          </button>
        )}
        {x.pages.map((id) => {
          const page = pages.find((p) => p.id === id);
          return (
            page && (
              <button
                type="button"
                className="text-button"
                key={id}
                onClick={() => showReference(id)}
              >
                <BookOpen size={13} aria-hidden="true" />
                {pageName(page)}
                {x.pages.length > 1 && ' (' + page.kind + ')'}
              </button>
            )
          );
        })}
        <button
          type="button"
          className="text-button clash-fine"
          onClick={() => {
            update((c) => itsFine(c, x));
            offerUndo('Left as it is.', { back: () => update((c) => notFine(c, x)) });
          }}
        >
          It’s fine
        </button>
      </div>
    </article>
  );
}

// The scenes that still count on it, by session. Pressing one reads its notes right here.
function Places({ places }: { places: Place[] }) {
  const { campaign } = useDeskContext(),
    [open, setOpen] = useState('');
  return (
    <ul className="clash-places">
      {places.map((p) => {
        const scene = p.scenes.find((s) => open === p.sessionId + ':' + s.scene),
          plan = campaign.sessions.find((s) => s.id === p.sessionId)?.plan || '';
        return (
          <li key={p.sessionId}>
            <b>{p.session}</b>
            {p.scenes.map((s) => {
              const key = p.sessionId + ':' + s.scene;
              return (
                <button
                  type="button"
                  className="text-button"
                  key={key}
                  aria-expanded={open === key}
                  onClick={() => setOpen(open === key ? '' : key)}
                >
                  {curly(s.title || 'The whole plan')}
                </button>
              );
            })}
            {scene && (
              <div className="clash-scene" role="region" aria-label={scene.title} tabIndex={0}>
                <BookText text={scene.scene ? sceneNotes(plan, scene.scene) : plan} linkEvery />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Notes({
  notes,
  kept,
  onKeep,
}: {
  notes: ClashReply['notes'];
  kept: readonly string[];
  onKeep: (note: ClashReply['notes'][number]) => void;
}) {
  if (!notes.length)
    return (
      <p className="clash-say" role="status">
        Claude found nothing else likely to go wrong.
      </p>
    );
  return (
    <ul className="clash-notes" aria-label="From Claude">
      {notes.map((n) => (
        <li key={n.title + n.detail}>
          <b>{curly(n.title)}</b>
          <p>{curly(n.detail)}</p>
          <button
            type="button"
            className="text-button"
            disabled={kept.includes(n.detail)}
            onClick={() => onKeep(n)}
          >
            {kept.includes(n.detail) ? 'Kept' : 'Keep it as a follow-up'}
          </button>
        </li>
      ))}
    </ul>
  );
}
