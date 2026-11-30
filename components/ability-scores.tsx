// The six ability scores as a row of boxes: the modifier large, since that is what gets rolled, the score beneath it.
export type Ability = { name: string; score: string; mod: string };
const order = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

// "15 (+2)" → score 15, modifier +2; anything else stays whole as the score.
export function ability(name: string, text: string): Ability {
  const m = text.trim().match(/^(\d+)\s*\(\s*([+\-−–]?\s*\d+)\s*\)$/);
  return m
    ? { name, score: m[1], mod: m[2].replace(/\s/g, '').replace(/^[−–]/, '−').replace(/^-/, '−') }
    : { name, score: text.trim(), mod: '' };
}
// "STR 15 (+2) · DEX 12 (+1) · …" from a library entry's Ability scores section; null unless all six are there.
export function abilitiesIn(text: string): Ability[] | null {
  const found = [
    ...text.matchAll(/\b(STR|DEX|CON|INT|WIS|CHA)\s+(\d+\s*\(\s*[+\-−–]?\s*\d+\s*\))/g),
  ];
  const list = order.map((name) => found.find((m) => m[1] === name));
  return list.every(Boolean) ? list.map((m) => ability(m![1], m![2])) : null;
}
export const isAbilityHead = (heads: string[]) => heads.join(',') === order.join(',').toLowerCase();

export default function AbilityScores({ scores }: { scores: Ability[] }) {
  return (
    <dl className="ability-scores">
      {scores.map((a) => (
        <div key={a.name}>
          <dt>{a.name}</dt>
          <dd>
            {a.mod ? (
              <>
                <b>{a.mod}</b>
                <small>{a.score}</small>
              </>
            ) : (
              <b>{a.score}</b>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
