import { CornerDownRight } from 'lucide-react';
import BookText from '../../components/book-text';
import type { PlayLinks } from '../../components/book-text-render';
import DayLine from '../../components/day-line';
import { lastTimeOf } from '../../components/last-time';
import SceneText from '../../components/scene-text';
import type { Campaign, Session } from '../../lib/campaign';
import { memoryOf } from '../../lib/memory';
import { echoes, sessionTag } from '../../lib/playbook';
import { scenePage } from '../../lib/scene-page';
import { guidePart } from '../../lib/session-notes';
import { SayBox } from './parts';

// The night before its first scene and after its last: how it opens, and how it closes.

// What there is to open with: the guide's own recap, what was recorded last time, and the earlier choices that land
// tonight. Null when there is none of it, as in a first session, which opens on its first scene.
export function openingOf(campaign: Campaign, session: Session) {
  const guide = guidePart(session.plan, /^Opening recap\b/i),
    last = lastTimeOf(campaign, session),
    pb = memoryOf(campaign).playbook,
    coming = pb ? echoes(campaign, pb).filter((e) => e.sessionId === session.id) : [];
  return guide || last || coming.length ? { guide, last, coming } : null;
}
export type Opening = NonNullable<ReturnType<typeof openingOf>>;
export function OpeningPage({
  campaign,
  opening,
  plays,
  onCard,
}: {
  campaign: Campaign;
  opening: Opening;
  plays: PlayLinks;
  onCard: (id: string, from: string) => void;
}) {
  const { guide, last, coming } = opening,
    box = scenePage('', guide).says[0],
    rest = guide.replace(/^>.*(?:\n>.*)*$/gm, '').trim(),
    // The DM's own recap from Wrap up is read first, and the plan's after it.
    mine = last?.own,
    happened: readonly (readonly [string, readonly string[]])[] = mine
      ? mine.lists.map((l) => [l.title, l.items] as const)
      : last?.recap
        ? [
            ['What happened', last.recap.happened],
            ['What they got', last.recap.got],
            ['What it cost', last.recap.lost],
            ['Still owed', last.recap.owed],
          ]
        : [],
    own = last?.carried;
  return (
    <article className="card-page night-page">
      <h2 tabIndex={-1}>Last time</h2>
      <DayLine campaign={campaign} />
      {mine && mine.said.length > 0 && <SayBox text={mine.said.join('\n\n')} />}
      {box && !mine && <SayBox text={box.text} />}
      {happened.some(([, list]) => list.length) && (
        <section>
          {!mine && <h3>What you recorded, to read in your own words</h3>}
          <div className="card-aside">
            {happened.map(
              ([title, list]) =>
                list.length > 0 && (
                  <section key={title}>
                    <h4>{title}</h4>
                    <ul>
                      {list.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </section>
                ),
            )}
          </div>
        </section>
      )}
      {box && mine && (
        <section>
          <h3>The plan’s own opening</h3>
          <SayBox text={box.text} />
        </section>
      )}
      {rest && (
        <section>
          <h3>How to open</h3>
          <BookText text={rest} plays={plays} linkEvery />
        </section>
      )}
      {coming.length > 0 && (
        <section>
          <h3>Coming back tonight</h3>
          <ul className="coming-back">
            {coming.map((e) => (
              <li key={e.play.id + e.text}>
                <CornerDownRight size={16} aria-hidden="true" />
                <span>
                  <SceneText text={e.text} />{' '}
                  <button
                    type="button"
                    className="stage-link"
                    data-key={'card:' + e.play.id}
                    onClick={() => onCard(e.play.id, 'card:' + e.play.id)}
                  >
                    {sessionTag(campaign, e.from)}: {e.play.title}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {own && (
        <section>
          <h3>Just for you</h3>
          <div className="card-aside">
            {own.notes.map(([title, text]) => (
              <section key={title}>
                <h4>{title}</h4>
                <p>{text}</p>
              </section>
            ))}
            {[['Kept for later', own.kept] as const, ['Follow up', own.followUps] as const].map(
              ([title, list]) =>
                list.length > 0 && (
                  <section key={title}>
                    <h4>{title}</h4>
                    <ul>
                      {list.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </section>
                ),
            )}
          </div>
        </section>
      )}
    </article>
  );
}
// The guide's own end of the session: its closing question, what to record and what they earned.
export const endOf = (session: Session) => guidePart(session.plan, /^End of session\b/i);
export const EndPage = ({ text, plays }: { text: string; plays: PlayLinks }) => (
  <article className="card-page night-page">
    <h2 tabIndex={-1}>The end of the night</h2>
    <BookText text={text} plays={plays} linkEvery />
  </article>
);
