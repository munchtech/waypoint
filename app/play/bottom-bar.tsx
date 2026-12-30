import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CornerUpLeft,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import BookText from '../../components/book-text';
import { genericBack } from '../../components/notes-bar';
import SceneText from '../../components/scene-text';
import type { ScenePage } from '../../lib/scene-page';
import { curly } from '../../lib/curly';
import { bringBacks, guidePart, leastSpotlit } from '../../lib/session-notes';
import { useDeskContext } from '../use-desk';

// The one button that moves the night on, and beside it how to bring the table back to the scene and how the scene ends.
export default function BottomBar({
  ahead,
  back,
  onBack,
  onPull,
  pulling,
  notes,
  onNotes,
  skip,
  onSkip,
  go,
  onGo,
  children,
}: {
  // Reading a scene the table isn't in: the button that takes everyone there says so in another colour.
  ahead: boolean;
  back: string;
  onBack: () => void;
  onPull: () => void;
  pulling: boolean;
  // Whether the whole of the notes is open, if there are any.
  notes: '' | 'closed' | 'open';
  onNotes: () => void;
  // The scene after an optional one, to go there instead.
  skip: string;
  onSkip: () => void;
  go: { small: string; big: string };
  onGo: (press: { timeStamp: number }) => void;
  children: ReactNode;
}) {
  const { notice, undo, undoLast, setNoticeHeld, clashes, openClashes } = useDeskContext(),
    clash = clashes.fresh.length;
  return (
    <footer className={'stage-bar' + (ahead ? ' ahead' : '')}>
      {back ? (
        <button type="button" className="stage-plain" onClick={onBack}>
          <Undo2 size={18} aria-hidden="true" />
          {back}
        </button>
      ) : (
        <button
          type="button"
          className="stage-plain"
          data-panel
          aria-expanded={pulling}
          aria-keyshortcuts="b"
          title="When a joke runs on and the scene stalls (press B)"
          onClick={onPull}
        >
          <CornerUpLeft size={18} aria-hidden="true" />
          Bring it back
        </button>
      )}
      {notes && (
        <button type="button" className="stage-plain" data-key="notes" onClick={onNotes}>
          <BookOpen size={18} aria-hidden="true" />
          {notes === 'open' ? 'Close the notes' : 'Full notes'}
        </button>
      )}
      {notice ? (
        // What was just done takes this place for a moment, so nothing covers the page. Screen readers hear it from the
        // app's own live region.
        <div
          className="stage-said"
          onPointerEnter={() => setNoticeHeld(true)}
          onPointerLeave={() => setNoticeHeld(false)}
          onFocus={() => setNoticeHeld(true)}
          onBlur={() => setNoticeHeld(false)}
        >
          <CheckCircle2 size={18} aria-hidden="true" />
          <span aria-hidden="true">{curly(notice)}</span>
          {undo && (
            <button type="button" className="stage-plain" onClick={undoLast}>
              <Undo2 size={16} aria-hidden="true" />
              Undo
            </button>
          )}
        </div>
      ) : (
        <p>{children}</p>
      )}
      {clash > 0 && (
        <button type="button" className="stage-plain stage-clash" onClick={() => openClashes()}>
          <TriangleAlert size={18} aria-hidden="true" />
          {clash > 1 ? clash + ' may clash later' : 'May clash later'}
        </button>
      )}
      {skip && (
        <button type="button" className="stage-plain stage-skip" onClick={onSkip}>
          <span>
            <small>Or skip it, on to</small>
            {curly(skip)}
          </span>
        </button>
      )}
      <button
        type="button"
        className={'stage-go' + (ahead ? ' ahead' : '')}
        aria-keyshortcuts="n"
        title="Press N"
        onClick={onGo}
      >
        <span>
          <small>{go.small}</small>
          {curly(go.big)}
        </span>
        <ArrowRight size={22} aria-hidden="true" />
      </button>
    </footer>
  );
}
// For when a joke runs on: the scene's own line, who has had the least of the night, and three quick moves.
export function PullPanel({
  page,
  plan,
  party,
  counts,
}: {
  page: ScenePage;
  plan: string;
  party: readonly { id: string; name: string }[];
  counts: Record<string, number>;
}) {
  const quiet = leastSpotlit([...party], counts),
    backs = bringBacks(plan),
    stuck = guidePart(plan, /^If you get stuck\b/i);
  return (
    <div className="stage-panel pull-panel" role="region" aria-label="Bring it back" data-panel>
      <p className="pull-line">
        <SceneText text={page.bring || genericBack} />
      </p>
      {quiet.length > 0 && quiet.length < party.length && (
        <p>
          <b>Least spotlight tonight:</b> {quiet.map((r) => r.name).join(', ')}. Ask what{' '}
          {quiet.length > 1 ? 'they’re' : quiet[0].name + ' is'} doing.
        </p>
      )}
      <p className="pull-tip">
        Most jokes end on their own. Laugh first; use this once, and never to tell anyone off.
      </p>
      {stuck && (
        <details>
          <summary>If you get stuck</summary>
          <BookText text={stuck} linkEvery />
        </details>
      )}
      {backs.length > 1 && (
        <details>
          <summary>Every scene’s way back</summary>
          <ul>
            {backs.map((b) => (
              <li key={b.scene + b.line}>
                <b>{curly(b.scene)}.</b> {curly(b.line)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
