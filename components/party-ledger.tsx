'use client';
import { useState } from 'react';
import { Users, Plus, Trash2, ScrollText, Sparkles } from 'lucide-react';
import BookText from './book-text';
import type { Campaign, Session } from '../lib/campaign';
import { bargainDue, daysOf, dropDue, readWhen, saveDue } from '../lib/game-days';
import { memoryOf, type Memory } from '../lib/memory';
import { count } from '../lib/plural';
import { THREAD_GAP, addBeat, removeBeat, setGoal, threadOf, threadStatus } from '../lib/threads';
import {
  ledgerKinds,
  partyBudget,
  sessionTag as sessionLabel,
  type Playbook,
} from '../lib/playbook';
// The roster changes only to a whole level from 1 to 20, so clearing the box to type 5 doesn't make it 15 on the way.
function LevelInput({ value, onChange }: { value: number; onChange: (level: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      aria-label="Level"
      type="number"
      min={1}
      max={20}
      value={typed ?? value}
      onChange={(e) => {
        const level = Number(e.target.value),
          fits = Number.isInteger(level) && level >= 1 && level <= 20;
        setTyped(fits ? null : e.target.value);
        if (fits) onChange(level);
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
export default function PartyLedger({
  campaign,
  session,
  update,
  pb,
  startLevel,
}: {
  campaign: Campaign;
  session: Session;
  update: (fn: (c: Campaign) => Campaign) => void;
  pb?: Playbook;
  startLevel?: number;
}) {
  const m = memoryOf(campaign),
    roster = m.roster || [],
    ledger = m.ledger || [],
    bargains = m.bargains || [];
  const [entry, setEntry] = useState({
      character: '',
      kind: 'Trade' as (typeof ledgerKinds)[number],
      weight: 'Keep',
      what: '',
      bell: '',
    }),
    // `due` is what the DM typed for the day, or null while it follows the terms ("for three days").
    [deal, setDeal] = useState({ with: '', terms: '', due: null as string | null }),
    [beatText, setBeatText] = useState<Record<string, string>>({});
  const named = roster.filter((r) => r.name.trim()),
    threads = threadStatus(campaign, roster, session.id);
  const levels = roster.map((r) => r.level),
    [low, mod, high] = partyBudget(levels);
  const bells =
    pb?.flags.filter((f) => f.group === 'Bells').map((f) => f.label.split(',')[0]) || [];
  const mutate = (fn: (m: Memory) => Memory) => update((c) => ({ ...c, memory: fn(memoryOf(c)) })),
    now = daysOf(campaign),
    dealDue = deal.due ?? String(readWhen(deal.terms, now, now.day)?.day || '');
  const setRoster = (fn: (r: NonNullable<Memory['roster']>) => NonNullable<Memory['roster']>) =>
    mutate((mem) => ({ ...mem, roster: fn(mem.roster || []) }));
  return (
    <div className="party-ledger">
      <section className="paper">
        <div className="section-title">
          <div>
            <span className="eyebrow">THE PARTY</span>
            <h3>
              <Users size={16} />
              Roster
            </h3>
            <p>Levels drive 2024 encounter difficulty everywhere in Prep.</p>
          </div>
          <button
            className="button small"
            disabled={roster.length >= 12}
            onClick={() =>
              setRoster((r) => [
                ...r,
                {
                  id: crypto.randomUUID(),
                  name: '',
                  player: '',
                  level: r[r.length - 1]?.level || startLevel || 1,
                  notes: '',
                },
              ])
            }
          >
            <Plus size={14} />
            Add character
          </button>
        </div>
        {roster.length ? (
          <table className="roster-table">
            <thead>
              <tr>
                <th>Character</th>
                <th>Player</th>
                <th>Level</th>
                <th>Notes (hook, what they lost)</th>
                <th>
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {roster.map((r) => (
                <tr key={r.id}>
                  <td>
                    <input
                      aria-label="Character name"
                      value={r.name}
                      maxLength={120}
                      onChange={(e) =>
                        setRoster((x) =>
                          x.map((y) => (y.id === r.id ? { ...y, name: e.target.value } : y)),
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label="Player name"
                      value={r.player}
                      maxLength={120}
                      onChange={(e) =>
                        setRoster((x) =>
                          x.map((y) => (y.id === r.id ? { ...y, player: e.target.value } : y)),
                        )
                      }
                    />
                  </td>
                  <td>
                    <LevelInput
                      value={r.level}
                      onChange={(level) =>
                        setRoster((x) => x.map((y) => (y.id === r.id ? { ...y, level } : y)))
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label="Notes"
                      value={r.notes}
                      maxLength={600}
                      onChange={(e) =>
                        setRoster((x) =>
                          x.map((y) => (y.id === r.id ? { ...y, notes: e.target.value } : y)),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={'Remove ' + (r.name || 'character')}
                      onClick={() => setRoster((x) => x.filter((y) => y.id !== r.id))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="tiny muted">
            No characters yet. Until you add them, Prep assumes four characters at the level the
            campaign expects for each session.
          </p>
        )}
        {roster.length > 0 && (
          <p className="tiny muted">
            2024 XP budget for this party: Low {low} · Moderate {mod} · High {high}.
          </p>
        )}
        {roster.length > 0 && (
          <button
            className="text-button"
            onClick={() =>
              setRoster((x) => x.map((y) => ({ ...y, level: Math.min(20, y.level + 1) })))
            }
          >
            Level everyone up
          </button>
        )}
        {named.length > 0 && (
          <div className="threads" id="personal-threads">
            <h4>
              <Sparkles size={14} />
              Personal threads
            </h4>
            <p className="tiny muted">
              What each character wants, or wants back, and the scenes that moved it. Aim for one
              beat each per act; the Prep page names anyone who has gone {THREAD_GAP} played
              sessions without one.
            </p>
            {threads.map((s) => {
              const r = s.member,
                beats = threadOf(r).beats;
              return (
                <div className={'thread' + (s.due ? ' due' : '')} key={r.id}>
                  <div className="thread-head">
                    <strong>{r.name}</strong>
                    <small>
                      {s.last
                        ? 'Last beat ' +
                          sessionLabel(campaign, s.last.sessionId) +
                          (s.without ? ' · ' + count(s.without, 'session') + ' since' : '')
                        : 'No beat yet'}
                      {s.due ? ' · due' : ''}
                    </small>
                  </div>
                  <label>
                    Wants
                    <input
                      aria-label={'What ' + r.name + ' wants'}
                      placeholder="What they want, or want back"
                      value={threadOf(r).goal}
                      maxLength={300}
                      onChange={(e) =>
                        setRoster((x) =>
                          x.map((y) => (y.id === r.id ? setGoal(y, e.target.value) : y)),
                        )
                      }
                    />
                  </label>
                  {beats.length > 0 && (
                    <ol className="beats">
                      {beats.map((b) => (
                        <li key={b.id}>
                          <span className="tag">{sessionLabel(campaign, b.sessionId)}</span>{' '}
                          {b.text}
                          <button
                            className="icon-button"
                            aria-label={'Remove beat: ' + b.text}
                            onClick={() =>
                              setRoster((x) =>
                                x.map((y) => (y.id === r.id ? removeBeat(y, b.id) : y)),
                              )
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                  <form
                    className="beat-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = beatText[r.id] || '';
                      if (!text.trim()) return;
                      setRoster((x) =>
                        x.map((y) =>
                          y.id === r.id
                            ? addBeat(y, { text, sessionId: session.id }, new Date().toISOString())
                            : y,
                        ),
                      );
                      setBeatText({ ...beatText, [r.id]: '' });
                    }}
                  >
                    <input
                      aria-label={'New beat for ' + r.name}
                      placeholder={'Tonight’s beat for ' + r.name}
                      value={beatText[r.id] || ''}
                      maxLength={300}
                      onChange={(e) => setBeatText({ ...beatText, [r.id]: e.target.value })}
                    />
                    <button className="button small" disabled={!(beatText[r.id] || '').trim()}>
                      <Plus size={13} />
                      Add beat
                    </button>
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <details className="paper" open={!!pb || ledger.length > 0 || bargains.length > 0}>
        <summary>Memory ledger & bargains</summary>
        <section id="memory-ledger" className="ledger-anchor" tabIndex={-1}>
          <span className="eyebrow">WHAT THE PARTY OWES</span>
          <h3>
            <ScrollText size={16} />
            Memory ledger
          </h3>
          <p className="muted">
            Players choose every memory. Keep the kinds apart: a Toll can never be bought back; a
            Tithe can be redeemed from its jar; eel bites return after a long rest.
          </p>
          <div className="ledger-form">
            <label>
              Character
              <input
                list="ledger-characters"
                value={entry.character}
                maxLength={120}
                onChange={(e) => setEntry({ ...entry, character: e.target.value })}
              />
            </label>
            <datalist id="ledger-characters">
              {roster.map((r) => (
                <option key={r.id} value={r.name} />
              ))}
            </datalist>
            <label>
              Kind
              <select
                value={entry.kind}
                onChange={(e) =>
                  setEntry({ ...entry, kind: e.target.value as (typeof ledgerKinds)[number] })
                }
              >
                {ledgerKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Weight
              <select
                value={entry.weight}
                onChange={(e) => setEntry({ ...entry, weight: e.target.value })}
              >
                {['Mote', 'Keep', 'Heartkeep', 'Knowing', '—'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            {entry.kind === 'Toll' && bells.length > 0 && (
              <label>
                Bell
                <select
                  value={entry.bell}
                  onChange={(e) => setEntry({ ...entry, bell: e.target.value })}
                >
                  <option value="">Choose a bell</option>
                  {bells.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="wide">
              What was given or lost (the player’s words)
              <input
                value={entry.what}
                maxLength={600}
                onChange={(e) => setEntry({ ...entry, what: e.target.value })}
              />
            </label>
            <button
              className="button primary"
              disabled={!entry.character.trim() || !entry.what.trim()}
              onClick={() => {
                mutate((mem) => ({
                  ...mem,
                  ledger: [
                    {
                      id: crypto.randomUUID(),
                      ...entry,
                      bell: entry.kind === 'Toll' ? entry.bell : '',
                      character: entry.character.trim(),
                      what: entry.what.trim(),
                      sessionId: session.id,
                      date: new Date().toISOString(),
                    },
                    ...(mem.ledger || []),
                  ],
                }));
                setEntry({ ...entry, what: '' });
              }}
            >
              <Plus size={14} />
              Record
            </button>
          </div>
          {ledger.length ? (
            <ul className="ledger-list">
              {ledger.map((l) => (
                <li key={l.id}>
                  <span className={'pill neutral kind-' + l.kind.toLowerCase()}>
                    {l.kind}
                    {l.weight && l.weight !== '—' ? ' · ' + l.weight : ''}
                    {l.bell ? ' · ' + l.bell : ''}
                  </span>
                  <div>
                    <strong>{l.character}</strong>
                    <p>{l.what}</p>
                    <small>
                      {sessionLabel(campaign, l.sessionId)} ·{' '}
                      {new Date(l.date).toLocaleDateString()}
                    </small>
                  </div>
                  <button
                    className="icon-button"
                    aria-label="Remove ledger entry"
                    onClick={() =>
                      mutate((mem) => ({
                        ...mem,
                        ledger: (mem.ledger || []).filter((x) => x.id !== l.id),
                      }))
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="tiny muted">Nothing recorded yet.</p>
          )}
          {pb?.references?.map((r) => (
            <details key={r.title} className="ledger-reference">
              <summary>{r.title}</summary>
              <BookText text={r.body} />
            </details>
          ))}
        </section>
        <section id="bargains" className="paper ledger-anchor" tabIndex={-1}>
          <span className="eyebrow">DEALS THE PARTY MADE</span>
          <h3>Bargain log</h3>
          <div className="ledger-form">
            <label>
              With
              <input
                value={deal.with}
                maxLength={160}
                onChange={(e) => setDeal({ ...deal, with: e.target.value })}
              />
            </label>
            <label className="wide">
              Terms
              <input
                value={deal.terms}
                maxLength={1200}
                onChange={(e) => setDeal({ ...deal, terms: e.target.value })}
              />
            </label>
            <label>
              Due on day (optional)
              <input
                type="number"
                min={1}
                max={9999}
                value={dealDue}
                title={'It’s day ' + now.day + ' in the campaign'}
                onChange={(e) => setDeal({ ...deal, due: e.target.value })}
              />
            </label>
            <button
              className="button primary"
              disabled={!deal.with.trim() || !deal.terms.trim()}
              onClick={() => {
                const id = crypto.randomUUID(),
                  day = Math.trunc(Number(dealDue));
                update((c) => {
                  const mem = memoryOf(c),
                    made: Campaign = {
                      ...c,
                      memory: {
                        ...mem,
                        bargains: [
                          {
                            id,
                            with: deal.with.trim(),
                            terms: deal.terms.trim(),
                            status: 'Open',
                            sessionId: session.id,
                            date: new Date().toISOString(),
                          },
                          ...(mem.bargains || []),
                        ],
                      },
                    };
                  return day > 0
                    ? saveDue(
                        made,
                        {
                          text: deal.with.trim() + ': ' + deal.terms.trim(),
                          day,
                          part: readWhen(deal.terms, now, now.day)?.part,
                          bargain: id,
                        },
                        session.id,
                      )
                    : made;
                });
                setDeal({ with: '', terms: '', due: null });
              }}
            >
              <Plus size={14} />
              Add bargain
            </button>
          </div>
          {bargains.length ? (
            <ul className="ledger-list">
              {bargains.map((b) => (
                <li key={b.id}>
                  <select
                    aria-label={'Status of bargain with ' + b.with}
                    value={b.status}
                    onChange={(e) =>
                      mutate((mem) => ({
                        ...mem,
                        bargains: (mem.bargains || []).map((x) =>
                          x.id === b.id ? { ...x, status: e.target.value as typeof b.status } : x,
                        ),
                      }))
                    }
                  >
                    {['Open', 'Kept', 'Broken'].map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                  <div>
                    <strong>{b.with}</strong>
                    <p>{b.terms}</p>
                    <small>
                      {sessionLabel(campaign, b.sessionId)}
                      {b.status === 'Open' &&
                        bargainDue(campaign, b.id) &&
                        ' · due on day ' + bargainDue(campaign, b.id)!.day}
                    </small>
                  </div>
                  <button
                    className="icon-button"
                    aria-label="Remove bargain"
                    onClick={() =>
                      update((c) => {
                        const mem = memoryOf(c),
                          due = bargainDue(c, b.id),
                          without: Campaign = {
                            ...c,
                            memory: {
                              ...mem,
                              bargains: (mem.bargains || []).filter((x) => x.id !== b.id),
                            },
                          };
                        return due ? dropDue(without, due.id) : without;
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="tiny muted">No bargains recorded yet.</p>
          )}
        </section>
      </details>
    </div>
  );
}
