import AbilityScores, { abilitiesIn } from './ability-scores';
const headings = new Set([
  'Casting time',
  'Range',
  'Components',
  'Duration',
  'Armor class',
  'Hit points',
  'Speed',
  'Ability scores',
  'Saving throws',
  'Skills',
  'Vulnerabilities',
  'Resistances',
  'Damage immunities',
  'Condition immunities',
  'Senses',
  'Passive perception',
  'Languages',
  'Alignment',
  'Description',
  'At higher levels',
  'Traits',
  'Actions',
  'Bonus actions',
  'Reactions',
  'Legendary actions',
  'Mythic actions',
  'Spellcasting',
  'Weight',
  'Value',
  'Damage',
  'Properties',
  'Additional information',
  'Prerequisites',
  'Hit dice',
  'Saving throw proficiencies',
  'Starting proficiencies',
  'Starting equipment',
  'Feature index',
  'Size',
  'Ability adjustments',
  'Skill proficiencies',
  'Tool proficiencies',
  'Language type',
  'Typical speakers',
  'Script',
  'Ability',
  'Table',
  'Immunities',
  'Crew capacity',
  'Passenger capacity',
  'Cargo capacity',
  'Terrain',
]);
export default function RuleBody({ body }: { body: string }) {
  return (
    <div className="rule-body rule-sections">
      {body.split(/\n\s*\n/).map((text, i) => {
        const cut = text.indexOf('\n'),
          heading = cut >= 0 ? text.slice(0, cut) : '',
          scores = heading === 'Ability scores' ? abilitiesIn(text.slice(cut + 1)) : null;
        return headings.has(heading) ? (
          <section key={i}>
            <h4>{heading}</h4>
            {scores ? <AbilityScores scores={scores} /> : <p>{text.slice(cut + 1)}</p>}
          </section>
        ) : (
          <p key={i}>{text}</p>
        );
      })}
    </div>
  );
}
