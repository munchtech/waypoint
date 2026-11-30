import type { MouseEvent } from 'react';
// A progress clock: a circle cut into segments that fill clockwise from the top, and turns red when full. With set, a
// click on a segment fills the clock up to it, or takes it back when it is the last one filled. Clocks of one or more
// than 12 segments draw a single arc, and a click sets them by where on the dial it lands. Marks put a tick on the rim
// at those steps, such as the points where something happens. The pointer is the only way in here; each place that
// shows a clock keeps its own buttons or slider for the keyboard.
const R = 46;
const xy = (f: number, r = R) => {
  const a = f * 2 * Math.PI - Math.PI / 2;
  return [+(r * Math.cos(a)).toFixed(2), +(r * Math.sin(a)).toFixed(2)];
};
const wedge = (from: number, to: number) =>
  `M0,0L${xy(from)}A${R},${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${xy(to)}Z`;

export function ProgressClock({
  value,
  max,
  size = 40,
  set,
  label,
  marks,
}: {
  value: number;
  max: number;
  size?: number;
  set?: (value: number) => void;
  // Read out in place of "3 of 6"; leave it out where the number is already on screen beside the clock.
  label?: string;
  marks?: number[];
}) {
  const n = Math.max(1, Math.round(max)),
    v = Math.max(0, Math.min(n, Math.round(value))),
    arc = n === 1 || n > 12;
  const step = (to: number) => set?.(to === v ? to - 1 : to);
  // The fraction of a turn clockwise from the top where the click landed, rounded up to a whole step.
  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(),
      turn =
        (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) /
          (2 * Math.PI) +
          1.25) %
        1;
    step(Math.max(1, Math.ceil(turn * n)));
  };
  return (
    <svg
      className={
        'progress-clock' + (v >= n ? ' full' : '') + (set ? ' settable' : '') + (arc ? ' arc' : '')
      }
      width={size}
      height={size}
      viewBox="-50 -50 100 100"
      onClick={arc && set ? pick : undefined}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {arc ? (
        <>
          <circle r={R} className="empty" />
          {v >= n ? (
            <circle r={R} className="filled" />
          ) : (
            v > 0 && <path className="filled" d={wedge(0, v / n)} />
          )}
        </>
      ) : (
        Array.from({ length: n }, (_, i) => (
          <path
            key={i}
            className={i < v ? 'filled' : 'empty'}
            d={wedge(i / n, (i + 1) / n)}
            onClick={set ? () => step(i + 1) : undefined}
          />
        ))
      )}
      <circle r={R} className="rim" />
      {marks
        ?.filter((m) => m > 0 && m < n)
        .map((m) => {
          const [x1, y1] = xy(m / n, R - 10),
            [x2, y2] = xy(m / n, R + 3);
          return (
            <line
              key={m}
              className={'mark' + (v >= m ? ' reached' : '')}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
            />
          );
        })}
    </svg>
  );
}
