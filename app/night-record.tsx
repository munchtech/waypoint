import { Check, Heart, Plus, ThumbsDown, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Campaign, Event } from '../lib/campaign';
import { curly } from '../lib/curly';
import { fightsLeft, foughtText } from '../lib/fought';
import { memoryOf, type TableMarker } from '../lib/memory';
import { fightKey, missedPlays, notPlayed, useOpenedPlays } from '../lib/opened-plays';
import type { Play } from '../lib/playbook';
import { jotDown, newStamp, putBack, recordPlay, stampOf, takeBack } from '../lib/record-play';
import type { Visit } from '../lib/scene-now';
import { cardChoice, type ScenePage } from '../lib/scene-page';
import {
  byScene,
  dateIn,
  mayHaveDone,
  nightLines,
  sceneTitle,
  tellIt,
  type NightLine,
} from '../lib/write-up';
import { useDeskContext } from './use-desk';

// Wrap up's own list of the night: what was written down as it was played, scene by scene. A tick puts a line in the
// players' recap; pressing its words changes them. A scene nothing was written down in offers what the plan had them do.

const short = (text: string) => (text.length > 70 ? text.slice(0, 70).trimEnd() + '…' : text);

// One box of typing that Enter keeps, as going elsewhere does, and Escape leaves. `key` says it was done from the
// keyboard, which then needs somewhere to go; a press elsewhere has already taken it there.
function Typing({
  value = '',
  label,
  placeholder,
  onKeep,
  onLeave,
}: {
  value?: string;
  label: string;
  placeholder?: string;
  onKeep: (text: string, key: boolean) => void;
  onLeave: (key: boolean) => void;
}) {
  const [text, setText] = useState(value),
    box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus();
    box.current?.setSelectionRange(box.current.value.length, box.current.value.length);
  }, []);
  return (
    <textarea
      ref={box}
      className="night-typing"
      rows={value.length > 90 ? 3 : 2}
      maxLength={2000}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        // The whole window was left, not this box: it is still the one being typed in.
        if (document.activeElement === box.current) return;
        const done = () => {
          if (text.trim() && text.trim() !== value) onKeep(text.trim(), false);
          onLeave(false);
        };
        // What is being pressed must stay where it is until the press is over.
        if (!document.querySelector(':active')) done();
        else
          window.addEventListener('mouseup', () => setTimeout(done), { once: true, capture: true });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          // Leaves the box, not the dialog it is in.
          e.preventDefault();
          onLeave(true);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (!text.trim()) return onLeave(true);
          onKeep(text.trim(), true);
          setText('');
        }
      }}
    />
  );
}

function Line({
  line,
  onTell,
  onText,
  onFeel,
  onOff,
}: {
  line: NightLine;
  onTell: (on: boolean) => void;
  // Only for what the DM wrote or recorded.
  onText?: (text: string) => void;
  onFeel?: (feel: Event['enjoyment']) => void;
  onOff?: () => void;
}) {
  const [editing, setEditing] = useState(false),
    button = useRef<HTMLButtonElement>(null),
    back = useRef(false),
    close = (key: boolean) => {
      back.current = key;
      setEditing(false);
    },
    feel = line.event?.enjoyment,
    said = (line.kind ? line.kind + ': ' : '') + line.text,
    words = (
      <>
        {line.kind && <b>{line.kind} </b>}
        {curly(line.text)}
      </>
    );
  useEffect(() => {
    if (editing || !back.current) return;
    back.current = false;
    button.current?.focus();
  }, [editing]);
  return (
    <li data-line={line.id} className={line.tell ? 'told' : undefined}>
      <input
        type="checkbox"
        checked={line.tell}
        disabled={!line.words}
        aria-label={'In the players’ recap: ' + short(said)}
        onChange={(e) => onTell(e.target.checked)}
      />
      {editing && onText ? (
        <Typing
          value={line.text}
          label="What happened"
          onKeep={(text, key) => {
            onText(text);
            close(key);
          }}
          onLeave={close}
        />
      ) : onText ? (
        <button
          type="button"
          ref={button}
          className="night-words"
          title="Change it"
          onClick={() => setEditing(true)}
        >
          {words}
        </button>
      ) : (
        <span className="night-words">{words}</span>
      )}
      <span className="night-acts">
        {onFeel &&
          (
            [
              ['Loved it', 'They loved this', Heart],
              ['Less of this', 'Less of this', ThumbsDown],
            ] as const
          ).map(([value, name, Icon]) => (
            <button
              type="button"
              key={value}
              title={name}
              aria-label={name + ': ' + short(said)}
              aria-pressed={feel === value}
              onClick={() => onFeel(feel === value ? 'Neutral' : value)}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        {onOff && (
          <button
            type="button"
            className="night-off"
            title="It didn’t happen"
            aria-label={'Take it off: ' + short(said)}
            onClick={onOff}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </span>
    </li>
  );
}

const Chips = ({
  items,
  onPick,
}: {
  items: readonly { key: string; label: string; text: string }[];
  onPick: (key: string) => void;
}) =>
  items.map((i) => (
    <button
      type="button"
      key={i.key}
      className="night-chip"
      title={'Write it down: ' + i.text}
      onClick={() => onPick(i.key)}
    >
      <Check size={14} aria-hidden="true" />
      {curly(i.label)}
    </button>
  ));

export default function NightRecord({
  pages,
  cards,
  visits,
  played,
}: {
  pages: readonly ScenePage[];
  cards: readonly Play[];
  visits: readonly Visit[];
  played: readonly string[];
}) {
  const { campaign, session, update, offerUndo } = useDeskContext(),
    opened = useOpenedPlays(session.id),
    [adding, setAdding] = useState<string | null>(null),
    list = useRef<HTMLElement>(null),
    // What has the keyboard once the list has changed: the line just written, or the one after the line taken off.
    then = useRef('');
  const lines = nightLines(campaign, session, visits),
    groups = byScene(lines, played, session.plan),
    pageOf = (scene: string) => pages.find((p) => p.scene === scene),
    missed = session.done ? [] : missedPlays(campaign, session, opened, '', 12),
    // What may have been done in a scene: the cards opened in it, and its choices when nothing at all is written down.
    maybe = groups.map((g) => {
      const page = pageOf(g.scene),
        own = missed
          .filter((p) => (p.scene || '') === g.scene)
          .map((p) => ({
            key: p.id,
            label: cardChoice(p).label,
            text: p.title.replace(/\.$/, '') + '.',
            play: p as Play | undefined,
          })),
        choices = page && !g.lines.length ? mayHaveDone(page, cards) : [];
      return [
        ...own,
        ...choices
          .filter((c) => !own.some((o) => o.key === c.play?.id))
          .map((c) => ({ ...c, key: c.text })),
      ].slice(0, 8);
    }),
    asked = new Set(maybe.flat().map((m) => m.play?.id)),
    rest = missed.filter((p) => !asked.has(p.id)),
    fights = session.done ? [] : fightsLeft(campaign, session, opened);
  useEffect(() => {
    if (!then.current) return;
    list.current?.querySelector<HTMLElement>(then.current)?.focus();
    then.current = '';
  }, [lines]);

  // Writes something down where it happened: a card with its world changes, or a line of the DM's own.
  function write(text: string, scene: string, play?: Play, style?: Event['style']) {
    const stamp = { ...newStamp(), date: dateIn(campaign, session, visits, scene) };
    update((c) =>
      play
        ? recordPlay(c, play as Parameters<typeof recordPlay>[1], session.id, stamp, text)
        : jotDown(c, text, session.id, stamp, style),
    );
    offerUndo('Written down: ' + short(text), stamp);
    return stamp.event;
  }
  const pick = (scene: string, m: { text: string; play?: Play }) => {
    then.current = `[data-line="${write(m.text, scene, m.play)}"] input`;
  };
  function takeOff(line: NightLine) {
    const i = lines.indexOf(line),
      next = [lines[i + 1], lines[i - 1]].find((l) => l && l.scene === line.scene),
      was = campaign;
    then.current = next
      ? `[data-line="${next.id}"] input`
      : `[data-add="${CSS.escape(line.scene)}"]`;
    if (line.event) {
      const stamp = stampOf(campaign, line.event);
      update((c) => takeBack(c, stamp).campaign);
      offerUndo('Taken off: ' + short(line.text), {
        back: () => update((c) => putBack(c, was, stamp)),
      });
      return;
    }
    const mark = memoryOf(campaign).markers?.find((k) => k.id === line.id);
    if (!mark) return;
    const markers = (c: Campaign, change: (all: TableMarker[]) => TableMarker[]): Campaign => ({
      ...c,
      memory: { ...memoryOf(c), markers: change(memoryOf(c).markers || []) },
    });
    update((c) => markers(c, (all) => all.filter((k) => k.id !== mark.id)));
    offerUndo('Taken off: ' + line.kind + '.', {
      back: () =>
        update((c) => markers(c, (all) => [...all.filter((k) => k.id !== mark.id), mark])),
    });
  }
  function reword(line: NightLine, text: string) {
    update((c) => {
      if (line.event)
        return { ...c, events: c.events.map((e) => (e.id === line.id ? { ...e, text } : e)) };
      const m = memoryOf(c);
      return {
        ...c,
        memory: {
          ...m,
          markers: m.markers?.map((k) =>
            k.id === line.id ? { ...k, text: text.slice(0, 500) } : k,
          ),
        },
      };
    });
  }
  const adder = (scene: string) =>
    adding === scene ? (
      <Typing
        label={'What happened in ' + (sceneTitle(scene) || 'the night')}
        placeholder="They bluff the guard, and he lets them through."
        onKeep={(text) => write(text, scene)}
        onLeave={(key) => {
          if (key) then.current = `[data-add="${CSS.escape(scene)}"]`;
          setAdding((now) => (now === scene ? null : now));
        }}
      />
    ) : null;
  const nothing = !groups.length;
  return (
    <section className="night-record" aria-label="What happened" ref={list}>
      <h3>What happened</h3>
      <p className="tiny muted">
        {nothing
          ? 'Nothing was written down tonight. Add what you remember: a line or two is enough.'
          : 'Ticked lines go in the players’ recap. Press the words to change them.'}
      </p>
      {(nothing ? [{ scene: '', lines: [] }] : groups).map((g, i) => (
        <div key={g.scene} className="night-scene">
          <div className="night-scene-head">
            <h4>{curly(sceneTitle(g.scene)) || (nothing ? 'Tonight' : 'Through the night')}</h4>
            {adding !== g.scene && (
              <button
                type="button"
                className="text-button"
                data-add={g.scene}
                aria-label={'Add a line to ' + (sceneTitle(g.scene) || 'the night')}
                onClick={() => setAdding(g.scene)}
              >
                <Plus size={15} aria-hidden="true" />
                Add a line
              </button>
            )}
          </div>
          {g.lines.length > 0 && (
            <ul>
              {g.lines.map((l) => (
                <Line
                  key={l.id}
                  line={l}
                  onTell={(on) => update((c) => tellIt(c, session.id, l.id, on))}
                  onText={l.person || !l.words ? undefined : (text) => reword(l, text)}
                  onFeel={
                    l.event &&
                    ((enjoyment) =>
                      update((c) => ({
                        ...c,
                        events: c.events.map((e) => (e.id === l.id ? { ...e, enjoyment } : e)),
                      })))
                  }
                  onOff={l.person ? undefined : () => takeOff(l)}
                />
              ))}
            </ul>
          )}
          {adder(g.scene)}
          {maybe[i]?.length > 0 && (
            <div
              className="night-maybe"
              role="group"
              aria-label={'What they may have done in ' + sceneTitle(g.scene)}
            >
              <small>{g.lines.length ? 'This too?' : 'Nothing written down here. They…'}</small>
              <Chips
                items={maybe[i]}
                onPick={(key) =>
                  pick(
                    g.scene,
                    maybe[i].find((m) => m.key === key)!,
                  )
                }
              />
            </div>
          )}
        </div>
      ))}
      {rest.length + fights.length > 0 && (
        <div className="night-scene night-missed" role="group" aria-label="Did these happen?">
          <div className="night-scene-head">
            <h4>Did any of these happen?</h4>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                notPlayed(session.id, [
                  ...rest.map((p) => p.id),
                  ...fights.map((f) => fightKey(f.id)),
                ])
              }
            >
              {rest.length + fights.length === 1 ? 'No' : 'None of these'}
            </button>
          </div>
          <div className="night-maybe">
            <Chips
              items={[
                ...rest.map((p) => ({ key: p.id, label: p.title, text: p.title })),
                ...fights.map((f) => ({
                  key: fightKey(f.id),
                  label: 'The fight: ' + f.title,
                  text: foughtText(f.title),
                })),
              ]}
              onPick={(key) => {
                const card = rest.find((p) => p.id === key),
                  fight = fights.find((f) => fightKey(f.id) === key);
                if (card)
                  pick(card.scene || '', { text: card.title.replace(/\.$/, '') + '.', play: card });
                if (fight) {
                  const at = pages.find((p) =>
                    p.groups.some((g) => g.items.some((c) => c.fight === fight.id)),
                  )?.scene;
                  then.current = `[data-line="${write(foughtText(fight.title), at || '', undefined, 'Combat')}"] input`;
                }
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
