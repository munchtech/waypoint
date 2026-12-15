'use client';
import { Fragment, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

// A skill challenge written in the notes ("three successes before two failures") gets a tally beside it, so the DM
// doesn't keep it on paper. The count lasts while the app is open (sessionStorage), per text and per challenge in it.
const numbers: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const count = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)';
const pattern = () =>
  new RegExp('\\b' + count + ' successes? before ' + count + ' failures?', 'gi');
const toNumber = (word: string) => numbers[word.toLowerCase()] || Number(word) || 0;

export type Tally = { at: number; end: number; need: number; fails: number };
export function findTallies(text: string): Tally[] {
  const out: Tally[] = [];
  for (const m of (text || '').matchAll(pattern())) {
    const need = toNumber(m[1]),
      fails = toNumber(m[2]);
    if (need > 0 && need <= 12 && fails > 0 && fails <= 12)
      out.push({ at: m.index!, end: m.index! + m[0].length, need, fails });
  }
  return out;
}

// A short, stable key for a text, so the same challenge keeps its count when the card closes and opens again.
function hash(text: string) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
type Count = { won: number; lost: number };
const read = (key: string): Count => {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (v && typeof v.won === 'number' && typeof v.lost === 'number') return v;
  } catch {}
  return { won: 0, lost: 0 };
};

export function SkillTally({ need, fails, id }: { need: number; fails: number; id: string }) {
  const key = 'waypoint-tally:' + id;
  const [c, setC] = useState<Count>(() => read(key));
  const save = (next: Count) => {
    setC(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };
  const over = c.won >= need ? 'won' : c.lost >= fails ? 'lost' : '';
  return (
    <span
      className={'skill-tally' + (over ? ' ' + over : '')}
      role="group"
      aria-label={'Skill challenge: ' + need + ' successes before ' + fails + ' failures'}
    >
      <button
        type="button"
        disabled={!!over}
        title="A success. Right-click to take one back."
        onClick={() => save({ ...c, won: c.won + 1 })}
        onContextMenu={(e) => {
          e.preventDefault();
          save({ ...c, won: Math.max(0, c.won - 1) });
        }}
      >
        ✓ {c.won}/{need}
      </button>
      <button
        type="button"
        disabled={!!over}
        title="A failure. Right-click to take one back."
        onClick={() => save({ ...c, lost: c.lost + 1 })}
        onContextMenu={(e) => {
          e.preventDefault();
          save({ ...c, lost: Math.max(0, c.lost - 1) });
        }}
      >
        ✗ {c.lost}/{fails}
      </button>
      {over && <strong role="status">{over === 'won' ? 'They did it' : 'It failed'}</strong>}
      {(c.won > 0 || c.lost > 0) && (
        <button
          type="button"
          className="tally-reset"
          aria-label="Start the tally again"
          title="Start the tally again"
          onClick={() => save({ won: 0, lost: 0 })}
        >
          <RotateCcw size={12} />
        </button>
      )}
    </span>
  );
}

// Text with a tally after each skill challenge in it; the rest goes through `render` as before. `whole` is the full
// text the piece comes from, so two cards with the same wording keep their own counts.
export function withTallies(
  text: string,
  render: (piece: string) => ReactNode,
  whole = text,
): ReactNode {
  const found = findTallies(text);
  if (!found.length) return render(text);
  const base = hash(whole);
  const out: ReactNode[] = [];
  let from = 0;
  found.forEach((t, i) => {
    out.push(
      <Fragment key={'t' + i}>
        {render(text.slice(from, t.end))}{' '}
        <SkillTally
          need={t.need}
          fails={t.fails}
          id={base + '-' + hash(text.slice(t.at, t.end)) + '-' + i}
        />
      </Fragment>,
    );
    from = t.end;
  });
  if (from < text.length) out.push(<Fragment key="rest">{render(text.slice(from))}</Fragment>);
  return out;
}
