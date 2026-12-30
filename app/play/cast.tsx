import { UserPlus } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import SceneText from '../../components/scene-text';
import type { Campaign } from '../../lib/campaign';
import { curly } from '../../lib/curly';
import { memoryOf } from '../../lib/memory';
import { wordsOnly, type Fact, type Person } from '../../lib/scene-page';
import { artFor } from '../../lib/token-art';
import type { OpenPage } from './parts';

// The right side: who is in the scene and how they talk, what the party can learn from it, and the party itself.

function Portrait({ campaign, name }: { campaign: Campaign; name: string }) {
  const image = artFor(memoryOf(campaign).tokens || [], name)?.image;
  return image ? (
    <img src={image} alt="" />
  ) : (
    <span className="no-portrait" aria-hidden="true">
      {name.replace(/^the\s+/i, '').charAt(0)}
    </span>
  );
}
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1),
  manner = (p: Person) => capital(p.manner || p.voice || p.about),
  idOf = (p: Person) => p.page || p.name;
// With no room for all of it, most of what someone might say waits to be asked for.
function Whole({
  campaign,
  person: p,
  brief,
  onChange,
}: {
  campaign: Campaign;
  person: Person;
  brief: boolean;
  onChange: (page: string, from: string) => void;
}) {
  const [asked, setAsked] = useState(false),
    extra = p.lines.length - 1 + (p.more ? 1 : 0),
    hidden = brief && !asked && extra > 1 ? extra : 0;
  return (
    <div className="cast-person">
      <Portrait campaign={campaign} name={p.name} />
      <div>
        <strong>
          <SceneText text={p.name} />
        </strong>
        {manner(p) && (
          <p>
            <SceneText text={manner(p)} />
          </p>
        )}
      </div>
      {p.page && p.voice && (
        <p>
          <b>Voice</b> <SceneText text={p.voice.charAt(0).toLowerCase() + p.voice.slice(1)} />
        </p>
      )}
      {p.wants && (
        <p>
          <b>Wants</b> <SceneText text={p.wants.charAt(0).toLowerCase() + p.wants.slice(1)} />
        </p>
      )}
      {p.first && (
        <p className="cast-says">
          {p.firstWhen && <small>{curly(p.firstWhen)}</small>}
          <SceneText text={p.first} />
        </p>
      )}
      {(hidden ? p.lines.slice(0, 1) : p.lines).map((l) => (
        <p className="cast-says" key={l}>
          <SceneText text={l} />
        </p>
      ))}
      {p.more && !hidden && (
        <p>
          <SceneText text={p.more} />
        </p>
      )}
      {p.page && (
        <button
          type="button"
          className="stage-link"
          data-key={'person:' + p.page}
          onClick={() => onChange(p.page!, 'person:' + p.page)}
        >
          More, or change them
        </button>
      )}
      {hidden > 0 && (
        <button type="button" className="stage-link" onClick={() => setAsked(true)}>
          {hidden} more lines
        </button>
      )}
    </div>
  );
}
// Everyone in full where there is room for it. Otherwise one is, and the others wait below until they are pressed: with
// how they talk, or by name alone when there are many.
export function Cast({
  campaign,
  title,
  people,
  onMake,
  onChange,
}: {
  campaign: Campaign;
  title: string;
  people: readonly Person[];
  // Makes somebody up, and opens somebody made up.
  onMake: () => void;
  onChange: (page: string, from: string) => void;
}) {
  const [open, setOpen] = useState(people[0] ? idOf(people[0]) : ''),
    [all, setAll] = useState(people.length < 4),
    list = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const side = list.current?.parentElement;
    if (side && side.scrollHeight > side.clientHeight) setAll(false);
  }, []);
  const others = all ? [] : people.filter((p) => idOf(p) !== open),
    many = others.length > 2;
  return (
    <section aria-label={title} ref={list}>
      <div className="cast-head">
        <h3>{title}</h3>
        <button
          type="button"
          className="stage-link"
          title="A name, a look, a voice and something they want, for somebody the plan doesn’t have"
          onClick={onMake}
        >
          <UserPlus size={16} aria-hidden="true" />
          Make somebody up
        </button>
      </div>
      {!people.length && (
        <p className="scene-aside">
          Nobody in particular. Type a name in the box to look someone up.
        </p>
      )}
      {people
        .filter((p) => all || idOf(p) === open)
        .map((p) => (
          <Whole key={idOf(p)} campaign={campaign} person={p} brief={!all} onChange={onChange} />
        ))}
      {others.length > 0 && (
        <div className={many ? 'cast-others many' : 'cast-others'}>
          {others.map((p) => (
            <button
              type="button"
              key={idOf(p)}
              className="cast-person"
              title={many ? curly(wordsOnly(manner(p))) : undefined}
              aria-expanded={false}
              onClick={() => setOpen(idOf(p))}
            >
              <Portrait campaign={campaign} name={p.name} />
              <span>
                <strong>{curly(p.name)}</strong>
                {!many && <small>{curly(wordsOnly(manner(p)))}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
export function Learn({
  scene,
  facts,
  known,
  onLearn,
  onOpen,
  onCard,
}: {
  scene: string;
  facts: readonly Fact[];
  known: (fact: Fact) => boolean;
  onLearn: (fact: Fact) => void;
  onOpen: OpenPage;
  onCard: (id: string, from: string) => void;
}) {
  return (
    <section aria-label="They can learn">
      <h3>They can learn</h3>
      <ul className="learn-list">
        {facts.map((f, at) => {
          const knows = known(f),
            from = 'fact:' + at;
          return (
            <li key={f.label + at} className={knows ? 'known' : ''}>
              <input
                type="checkbox"
                checked={knows}
                aria-label={'They know: ' + f.label}
                onChange={() => onLearn(f)}
              />
              <button
                type="button"
                data-key={from}
                onClick={() =>
                  f.text
                    ? onOpen({ kind: 'fact', scene, at }, from)
                    : f.play
                      ? onCard(f.play, from)
                      : onLearn(f)
                }
              >
                {curly(f.label)}
                {f.dc && <small>{f.dc}</small>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
export function Party({
  party,
  counts,
  onLight,
}: {
  party: readonly { id: string; name: string }[];
  counts: Record<string, number>;
  onLight: (id: string, by: number) => void;
}) {
  if (!party.length) return null;
  return (
    <section className="spotlight" aria-label="The party’s spotlight">
      <h3>The party’s spotlight</h3>
      <div>
        {party.map((r) => (
          <button
            key={r.id}
            type="button"
            title="Press when this character takes the scene. Right-click takes one back."
            aria-label={`${r.name}: ${counts[r.id] || 0}. Add one`}
            onClick={() => onLight(r.id, 1)}
            onContextMenu={(e) => {
              e.preventDefault();
              onLight(r.id, -1);
            }}
          >
            {r.name.split(/\s+/)[0]}
            <small>{counts[r.id] || 0}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
