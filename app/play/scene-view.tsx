import { ChevronRight } from 'lucide-react';
import BookText from '../../components/book-text';
import type { PlayLinks } from '../../components/book-text-render';
import SceneText from '../../components/scene-text';
import { curly } from '../../lib/curly';
import type { Play } from '../../lib/playbook';
import { cardChoice, wordsOnly, type Choice, type ScenePage } from '../../lib/scene-page';
import { Act, SayBox, type OpenPage } from './parts';

// The first sentence or two of a scene's "Where and why", enough to place everyone; the rest is one press away.
function opening(where: string) {
  const words = wordsOnly(where);
  if (words.length <= 170) return { lead: where, whole: true };
  const rest = words.split(/(?<=[.!?]["”’]?)\s+(?=[\p{Lu}“"])/u);
  let lead = rest.shift() || '';
  while (rest.length && lead.split(' ').length < 9) lead += ' ' + rest.shift();
  return { lead, whole: !rest.length };
}
// A note short enough to read where it stands.
const SHORT = 150;

// One scene of the night on one page: where they are, what to say, what's going on, and what the party might do.
export default function SceneView({
  page,
  picture,
  cards,
  more,
  isDone,
  isRecorded,
  say,
  onSay,
  onOpen,
  onCard,
  onAllCards,
  plays,
}: {
  page: ScenePage;
  // The scene's map, fading in behind its name.
  picture: string;
  // Its cards that nothing on the page opens, and whether the night has others.
  cards: readonly Play[];
  more: boolean;
  isDone: (choice: Choice) => boolean;
  isRecorded: (play: Play) => boolean;
  say: number;
  onSay: (i: number) => void;
  onOpen: OpenPage;
  onCard: (id: string, from: string) => void;
  onAllCards: () => void;
  // Opens the cards its notes link to.
  plays: PlayLinks;
}) {
  const { scene } = page,
    { lead, whole } = opening(page.where),
    box = page.says[say] || page.says[0],
    notes = [
      ...(whole ? [] : [{ title: 'Where and why', text: page.where, at: -1 }]),
      ...(page.plain ? [] : page.notes.map((n, at) => ({ ...n, at }))),
    ],
    empty = page.plain && !page.text && !cards.length;
  return (
    <>
      <header className={'scene-head' + (picture ? ' pictured' : '')}>
        {picture && (
          <div
            className="scene-head-map"
            style={{ backgroundImage: 'url(' + picture + ')' }}
            aria-hidden="true"
          />
        )}
        <h2 tabIndex={-1}>{curly(page.title)}</h2>
        {lead && (
          <p>
            <SceneText text={lead} />
          </p>
        )}
      </header>
      {box && (
        <SayBox text={box.text} note={box.note}>
          {page.says.length > 1 && (
            <div className="say-tabs" role="group" aria-label="What to say">
              {page.says.map((s, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={s === box}
                  data-key={'say:' + i}
                  onClick={() => onSay(i)}
                >
                  {curly(s.when || 'Opening')}
                </button>
              ))}
            </div>
          )}
        </SayBox>
      )}
      {page.going && (
        <section>
          <h3>What’s really going on</h3>
          <p>
            <SceneText text={page.going} />
          </p>
        </section>
      )}
      {page.plain && page.text && (
        <div className="scene-plain">
          <BookText text={page.text} plays={plays} linkEvery />
        </div>
      )}
      {page.groups.map((g, group) => (
        <section key={g.title + group}>
          <h3>{curly(g.title)}</h3>
          {g.note && (
            <p className="scene-aside">
              <SceneText text={g.note} />
            </p>
          )}
          <div className="acts">
            {g.items.map((c, item) => (
              <Act
                key={item}
                from={['choice', group, item].join(':')}
                label={curly(c.label)}
                done={isDone(c)}
                fight={!!c.fight}
                onClick={() =>
                  onOpen({ kind: 'choice', scene, group, item }, ['choice', group, item].join(':'))
                }
              />
            ))}
          </div>
        </section>
      ))}
      {notes.length > 0 && (
        <section className="scene-notes">
          <h3>Good to know</h3>
          {notes.map((n) => {
            const words = wordsOnly(n.text);
            return n.at >= 0 && words.length <= SHORT && !/\n\s*(?:[-*|]|\d+\.)/.test(n.text) ? (
              <p key={n.at}>
                <strong>{curly(n.title)}</strong>{' '}
                <SceneText text={n.text.replace(/\s*\n\s*/g, ' ')} />
              </p>
            ) : (
              <button
                type="button"
                key={n.at}
                className="scene-note"
                data-key={'note:' + n.at}
                onClick={() => onOpen({ kind: 'note', scene, at: n.at }, 'note:' + n.at)}
              >
                <strong>{curly(n.title)}</strong>
                <span>{curly(words)}</span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            );
          })}
        </section>
      )}
      {cards.length > 0 && (
        <section>
          <h3>{page.groups.length ? 'Also ready' : 'If they…'}</h3>
          <div className="acts">
            {cards.map((p) => (
              <Act
                key={p.id}
                from={'card:' + p.id}
                label={curly(cardChoice(p).label)}
                done={isRecorded(p)}
                onClick={() => onCard(p.id, 'card:' + p.id)}
              />
            ))}
          </div>
        </section>
      )}
      {more && (
        <button type="button" className="stage-link" data-key="all-cards" onClick={onAllCards}>
          All of tonight’s cards
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      )}
      {empty && (
        <p className="scene-aside">
          Nothing is written for this yet. Type what they do in the box at the top: Waypoint finds
          what fits, or writes it down.
        </p>
      )}
    </>
  );
}
