'use client';
import { createContext, createElement, useContext, useState, type ReactNode } from 'react';
import { Dices } from 'lucide-react';
import { rollOn, rollText, type RollPart, type RollTable } from '../lib/roll-tables';

// A rollable table or list: a Roll button above it, the result beside the button, and the rolled row marked.
const Rolled = createContext<number | null>(null);
export function RollRow({
  as,
  row,
  children,
}: {
  as: 'tr' | 'li';
  row: number;
  children?: ReactNode;
}) {
  const rolled = useContext(Rolled) === row;
  return createElement(
    as,
    { className: rolled ? 'rolled' : undefined, 'aria-current': rolled ? 'true' : undefined },
    children,
  );
}
function RollParts({ parts }: { parts: RollPart[] }) {
  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <b key={i} className="dice-total" title={p.expr + ': ' + p.rolls.join(' + ')}>
            {p.total}
          </b>
        ),
      )}
    </>
  );
}
type Result = { roll: number; index: number; parts: RollPart[]; n: number };
// The latest roll first, then up to three before it.
export function useRoll(table: RollTable) {
  const [results, setResults] = useState<Result[]>([]);
  const roll = () => {
    const r = rollOn(table);
    setResults((list) => [
      {
        ...r,
        parts: r.index >= 0 ? rollText(table.entries[r.index]) : [],
        n: (list[0]?.n || 0) + 1,
      },
      ...list.slice(0, 3),
    ]);
  };
  return { result: results[0] || null, earlier: results.slice(1), roll };
}
export function RollButton({
  table,
  result,
  earlier = [],
  roll,
}: {
  table: RollTable;
  result: Result | null;
  earlier?: Result[];
  roll: () => void;
}) {
  return (
    <div className="roll-bar">
      <button type="button" className="button roll-button" onClick={roll}>
        <Dices size={15} /> {result ? 'Roll again' : 'Roll d' + table.sides}
      </button>
      <p className="roll-out" aria-live="polite">
        {result && (
          <>
            <strong
              key={result.n}
              className="roll-die"
              title={'Rolled ' + result.roll + ' on a d' + table.sides}
            >
              {result.roll}
            </strong>{' '}
            <span className="roll-text">
              {result.index < 0 ? 'No row for this roll.' : <RollParts parts={result.parts} />}
            </span>
          </>
        )}
      </p>
      {earlier.length > 0 && (
        <p className="roll-earlier">
          Earlier{' '}
          {earlier.map((r) => (
            <b key={r.n} title={r.index < 0 ? 'No row' : table.entries[r.index]}>
              {r.roll}
            </b>
          ))}
        </p>
      )}
    </div>
  );
}
// The table's rows as one strip, each as wide as its share of the die, the rolled one lit.
export function RollStrip({ table, row }: { table: RollTable; row: number | null }) {
  const labels = table.ranges.length <= 12;
  return (
    <div className="roll-strip" aria-hidden="true">
      {table.ranges.map(([lo, hi], i) => (
        <i
          key={i}
          className={i === row ? 'hit' : undefined}
          style={{ flexGrow: hi - lo + 1 }}
          title={(lo === hi ? lo : lo + '–' + hi) + ': ' + table.entries[i]}
        >
          {labels && (lo === hi ? lo : lo + '–' + hi)}
        </i>
      ))}
    </div>
  );
}
export default function RollableTable({
  table,
  children,
}: {
  table: RollTable;
  children: ReactNode;
}) {
  const { result, earlier, roll } = useRoll(table);
  return (
    <div className="roll-table">
      <RollButton table={table} result={result} earlier={earlier} roll={roll} />
      <Rolled.Provider value={result ? result.index : null}>{children}</Rolled.Provider>
    </div>
  );
}
