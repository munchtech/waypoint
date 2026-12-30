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
  manner = (p: Person) => capital(p.manner || p.voice || p.about);
function Whole({ campaign, person: p }: { campaign: Campaign; person: Person }) {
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
      {p.lines.map((l) => (
        <p className="cast-says" key={l}>
          <SceneText text={l} />
        </p>
      ))}
      {p.more && (
        <p>
          <SceneText text={p.more} />
        </p>
      )}
    </div>
  );
}
// Everyone in full where there is room for it; otherwise one is, and the others are shown by name until they are pressed.
export function Cast({
  campaign,
  title,
  people,
}: {
  campaign: Campaign;
  title: string;
  people: readonly Person[];
}) {
  const [open, setOpen] = useState(people[0]?.name || ''),
    [all, setAll] = useState(people.length < 4),
    list = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const side = list.current?.parentElement;
    if (side && side.scrollHeight > side.clientHeight) setAll(false);
  }, []);
  return (
    <section aria-label={title} ref={list}>
      <h3>{title}</h3>
      {!people.length && (
        <p className="scene-aside">
          Nobody in particular. Type a name in the box to look someone up.
        </p>
      )}
      {people.map((p) =>
        all || p.name === open ? (
          <Whole key={p.name} campaign={campaign} person={p} />
        ) : (
          <button
            type="button"
            key={p.name}
            className="cast-person"
            aria-expanded={false}
            onClick={() => setOpen(p.name)}
          >
            <Portrait campaign={campaign} name={p.name} />
            <span>
              <strong>{curly(p.name)}</strong>
              <small>{curly(wordsOnly(manner(p)))}</small>
            </span>
          </button>
        ),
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
