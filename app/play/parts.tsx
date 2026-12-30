import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Swords } from 'lucide-react';
import SceneText from '../../components/scene-text';
import type { PlayPage } from '../use-play';

// The small pieces every part of the Play screen is made of.

// Opens something over the scene. `from` is the button that was pressed, so closing it comes back to that button.
export type OpenPage = (page: PlayPage, from: string) => void;

// Text of one or more paragraphs, with its names and links.
export const Paragraphs = ({ text }: { text: string }) =>
  text
    .split(/\n+/)
    .filter((t) => t.trim())
    .map((t, i) => (
      <p key={i}>
        <SceneText text={t} />
      </p>
    ));
// Words to say aloud. Serif type on the Play screen always means this, and nothing else uses it for running text.
export function SayBox({
  text,
  note,
  children,
}: {
  text: string;
  // When or how to read it. Not read aloud.
  note?: string;
  children?: ReactNode;
}) {
  return (
    <div className={'say-box' + (text.length < 170 ? ' short' : '')}>
      <Paragraphs text={text} />
      {note && (
        <p className="say-note">
          <SceneText text={note} />
        </p>
      )}
      {children}
    </div>
  );
}
// Something the party might do.
export function Act({
  label,
  detail,
  done,
  fight,
  from,
  onClick,
}: {
  label: ReactNode;
  detail?: ReactNode;
  done?: boolean;
  fight?: boolean;
  from: string;
  onClick: () => void;
}) {
  const Icon = done ? Check : fight ? Swords : ArrowRight;
  return (
    <button
      type="button"
      className={'act' + (done ? ' done' : '') + (fight ? ' fight' : '')}
      data-key={from}
      onClick={onClick}
    >
      <span>
        {label}
        {done && <span className="sr-only"> (recorded)</span>}
        {detail && <small>{detail}</small>}
      </span>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
// The way back from whatever is open, named for where it goes.
export const BackTo = ({ to, onClick }: { to: string; onClick: () => void }) => (
  <button type="button" className="stage-back" onClick={onClick}>
    <ArrowLeft size={18} aria-hidden="true" />
    {to}
  </button>
);
export const timeText = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
