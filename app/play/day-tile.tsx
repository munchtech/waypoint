import { Check, Minus, Plus, Sunrise, X } from 'lucide-react';
import { useState } from 'react';
import type { Campaign, Session } from '../../lib/campaign';
import { curly } from '../../lib/curly';
import {
  dayParts,
  daysOf,
  deadlines,
  dropDue,
  isDue,
  nextMorning,
  readWhen,
  saveDue,
  sessionStart,
  stillDue,
  tickOff,
  timeName,
  whenDue,
  withDays,
  type DayPart,
  type Days,
  type Due,
  type GameTime,
  type NewDue,
} from '../../lib/game-days';
import { memoryOf } from '../../lib/memory';
import { useDeskContext } from '../use-desk';

// What day it is in the campaign, and what falls due. A scene that says when it happens moves the day on by itself.

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const Stepper = ({ day, onDay }: { day: number; onDay: (day: number) => void }) => (
  <div className="day-step">
    <button
      type="button"
      aria-label="A day earlier"
      disabled={day < 2}
      onClick={() => onDay(day - 1)}
    >
      <Minus size={16} aria-hidden="true" />
    </button>
    <strong aria-live="polite">Day {day}</strong>
    <button type="button" aria-label="A day later" onClick={() => onDay(day + 1)}>
      <Plus size={16} aria-hidden="true" />
    </button>
  </div>
);

// One line to add or change: what is coming, and when. A time in the words themselves ("in three days") is read as it
// is typed, until the DM picks another.
type Draft = NewDue & { id?: string; picked?: boolean };
function DueForm({
  draft,
  now,
  start,
  onDraft,
  onSave,
  onDrop,
}: {
  draft: Draft;
  now: GameTime;
  start: number;
  onDraft: (d: Draft) => void;
  onSave: () => void;
  onDrop?: () => void;
}) {
  function type(text: string) {
    const read = !draft.picked && readWhen(text, now, start);
    onDraft({ ...draft, text, ...(read ? { day: read.day, part: read.part } : {}) });
  }
  return (
    <form
      className="due-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.text.trim()) onSave();
      }}
    >
      <input
        aria-label="What’s coming?"
        placeholder="The ship sails in three days"
        maxLength={300}
        value={draft.text}
        onChange={(e) => type(e.target.value)}
      />
      <div>
        <Stepper day={draft.day} onDay={(day) => onDraft({ ...draft, day, picked: true })} />
        <select
          aria-label="Time of day"
          value={draft.part || ''}
          onChange={(e) =>
            onDraft({ ...draft, part: (e.target.value as DayPart) || undefined, picked: true })
          }
        >
          <option value="">Any time</option>
          {dayParts.map((p) => (
            <option key={p} value={p}>
              {capital(p)}
            </option>
          ))}
        </select>
        <button className="stage-plain" disabled={!draft.text.trim()}>
          {draft.id ? 'Save' : 'Add'}
        </button>
        {onDrop && (
          <button type="button" className="stage-link" onClick={onDrop}>
            Remove
          </button>
        )}
      </div>
    </form>
  );
}

export function NightDay({
  campaign,
  session,
  days,
  known,
  open,
  onToggle,
  onTime,
}: {
  campaign: Campaign;
  session: Session;
  // As saved, or worked out from the scenes so far until the DM first sets it.
  days: Days;
  // False in a campaign already under way whose day has never been set.
  known: boolean;
  open: boolean;
  onToggle: () => void;
  onTime: (to: GameTime) => void;
}) {
  const { update, offerUndo } = useDeskContext(),
    [draft, setDraft] = useState<Draft | null>(null),
    now: GameTime = days,
    start = sessionStart(days, session.id),
    due = stillDue(campaign),
    waiting = due.filter((d) => isDue(d, now)),
    bargains = memoryOf(campaign).bargains || [],
    undated = bargains.filter(
      (b) => b.status === 'Open' && !daysOf(campaign).due.some((d) => d.bargain === b.id),
    ),
    noted = open ? deadlines(session.plan, now, start, daysOf(campaign).due) : [],
    blank: Draft = { text: '', day: now.day + 1 };
  const change = (said: string, next: (c: Campaign) => Campaign) => {
    const before = memoryOf(campaign);
    update((c) => next(withDays(c, memoryOf(c).days || days)));
    offerUndo(said, {
      back: () =>
        update((c) => ({
          ...c,
          memory: { ...memoryOf(c), days: before.days, bargains: before.bargains },
        })),
    });
  };
  const add = (d: NewDue & { id?: string }) => {
    setDraft(null);
    change(
      (d.id ? 'Changed: ' : 'On the list: ') + curly(d.text) + ', ' + 'day ' + d.day + '.',
      (c) =>
        saveDue(
          c,
          { id: d.id, text: d.text, day: d.day, part: d.part, bargain: d.bargain },
          session.id,
        ),
    );
  };
  const settle = (d: Due, status: 'Kept' | 'Broken') =>
    change('The bargain is ' + status.toLowerCase() + '.', (c) => ({
      ...tickOff(c, d.id, session.id),
      memory: {
        ...memoryOf(tickOff(c, d.id, session.id)),
        bargains: (memoryOf(c).bargains || []).map((b) =>
          b.id === d.bargain ? { ...b, status } : b,
        ),
      },
    }));
  return (
    <div className="stage-tile" data-panel>
      <button
        type="button"
        className="night-clock night-day"
        aria-expanded={open}
        aria-label={
          known
            ? capital(timeName(now)) + (waiting.length ? '. Something is due' : '')
            : 'Set what day it is'
        }
        title="What day it is in the campaign, and what’s due"
        onClick={onToggle}
      >
        <strong>Day {known ? now.day : '?'}</strong>
        <small className={waiting.length ? 'due' : ''}>
          {known ? now.part : 'set it'}
          {waiting.length > 0 && ' · ' + waiting.length + ' due'}
        </small>
      </button>
      {open && (
        <div className="stage-panel day-panel" role="group" aria-label="The campaign’s days">
          <div className="day-parts" role="group" aria-label="Time of day">
            {dayParts.map((part) => (
              <button
                type="button"
                key={part}
                aria-pressed={known && part === now.part}
                onClick={() => (part !== now.part || !known) && onTime({ day: now.day, part })}
              >
                {capital(part)}
              </button>
            ))}
          </div>
          <div className="day-row">
            <Stepper day={now.day} onDay={(day) => onTime({ day, part: now.part })} />
            <button type="button" className="stage-plain" onClick={() => onTime(nextMorning(now))}>
              <Sunrise size={17} aria-hidden="true" />
              Next morning
            </button>
          </div>
          <h3>What’s due</h3>
          {due.length > 0 ? (
            <ul className="due-list">
              {due.map((d) =>
                draft?.id === d.id ? (
                  <li key={d.id}>
                    <DueForm
                      draft={draft}
                      now={now}
                      start={start}
                      onDraft={setDraft}
                      onSave={() => add(draft)}
                      onDrop={() => {
                        setDraft(null);
                        change('Off the list: ' + curly(d.text) + '.', (c) => dropDue(c, d.id));
                      }}
                    />
                  </li>
                ) : (
                  <li key={d.id} className={isDue(d, now) ? 'now' : ''}>
                    <button
                      type="button"
                      title="Change it"
                      onClick={() => setDraft({ ...d, picked: true })}
                    >
                      {curly(d.text)}
                      <small>
                        {capital(whenDue(d, now))}
                        {d.day > now.day + 1 && ', day ' + d.day}
                      </small>
                    </button>
                    {d.bargain ? (
                      <>
                        <button
                          type="button"
                          className="stage-plain"
                          title="They kept their side"
                          onClick={() => settle(d, 'Kept')}
                        >
                          <Check size={16} aria-hidden="true" />
                          Kept
                        </button>
                        <button
                          type="button"
                          className="stage-plain"
                          title="They broke it"
                          onClick={() => settle(d, 'Broken')}
                        >
                          <X size={16} aria-hidden="true" />
                          Broken
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="stage-plain"
                        title="It happened, or it no longer matters"
                        onClick={() =>
                          change('Done: ' + curly(d.text) + '.', (c) =>
                            tickOff(c, d.id, session.id),
                          )
                        }
                      >
                        <Check size={16} aria-hidden="true" />
                        Done
                      </button>
                    )}
                  </li>
                ),
              )}
            </ul>
          ) : (
            !noted.length && !undated.length && <p>Nothing yet. Write down what’s coming.</p>
          )}
          {(noted.length > 0 || undated.length > 0) && (
            <ul className="due-list offered" aria-label="Not on the list yet">
              {undated.slice(0, 3).map((b) => {
                const text = b.with + ': ' + b.terms,
                  read = readWhen(b.terms, now, start) || { day: now.day + 3 };
                return (
                  <li key={b.id}>
                    <span>
                      {curly(text)}
                      <small>A bargain with no day set</small>
                    </span>
                    <button
                      type="button"
                      className="stage-plain"
                      onClick={() =>
                        setDraft({ text: text.slice(0, 300), ...read, bargain: b.id, picked: true })
                      }
                    >
                      Set a day
                    </button>
                  </li>
                );
              })}
              {noted.map((d) => (
                <li key={d.text}>
                  <span>
                    {curly(d.text)}
                    <small>
                      In tonight’s notes: day {d.day}
                      {d.part && ', ' + d.part}
                    </small>
                  </span>
                  <button type="button" className="stage-plain" onClick={() => add(d)}>
                    <Plus size={16} aria-hidden="true" />
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!draft?.id && (
            <DueForm
              draft={draft || blank}
              now={now}
              start={start}
              onDraft={setDraft}
              onSave={() => draft && add(draft)}
            />
          )}
        </div>
      )}
    </div>
  );
}
