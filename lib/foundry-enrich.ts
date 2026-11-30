// Runnable rules text for a dnd5e world: the live link turns the checks, saves, damage, healing and conditions in the
// pages it sends into dnd5e's enrichers, so the GM clicks "DC 15 Dexterity saving throw" in a journal instead of typing a
// roll. Each enricher keeps the words it replaced as its label ({…}), so the page reads the same and htmlToMarkdown
// (lib/foundry-html) turns an edited page back into the same text. Only text between tags changes; links stay as they are.
const abilities: Record<string, string> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};
const skills: Record<string, string> = {
  acrobatics: 'acr',
  'animal handling': 'ani',
  arcana: 'arc',
  athletics: 'ath',
  deception: 'dec',
  history: 'his',
  insight: 'ins',
  intimidation: 'itm',
  investigation: 'inv',
  medicine: 'med',
  nature: 'nat',
  perception: 'prc',
  performance: 'prf',
  persuasion: 'per',
  religion: 'rel',
  'sleight of hand': 'slt',
  stealth: 'ste',
  survival: 'sur',
};
const damageTypes =
  'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
const conditions =
  'blinded|charmed|deafened|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious';
const ability = Object.keys(abilities).join('|');
const skill = Object.keys(skills).join('|');
const label = (s: string) => s.replace(/[{}[\]]/g, '');
const formula = (f: string) => f.replace(/\s+/g, '').replace(/[−–]/g, '-');

function enrichText(t: string) {
  return (
    t
      // DC 15 Dexterity saving throw / DC 15 Dexterity save
      .replace(
        new RegExp(`\\bDC (\\d{1,2}) (${ability}) (saving throw|save)\\b`, 'gi'),
        (all, dc, ab) => `[[/save ${abilities[ab.toLowerCase()]} ${dc}]]{${label(all)}}`,
      )
      // DC 13 Wisdom (Perception) check
      .replace(
        new RegExp(`\\bDC (\\d{1,2}) (?:(?:${ability}) )?\\((${skill})\\) check\\b`, 'gi'),
        (all, dc, sk) => `[[/skill ${skills[sk.toLowerCase()]} ${dc}]]{${label(all)}}`,
      )
      // DC 13 Perception check
      .replace(
        new RegExp(`\\bDC (\\d{1,2}) (${skill}) check\\b`, 'gi'),
        (all, dc, sk) => `[[/skill ${skills[sk.toLowerCase()]} ${dc}]]{${label(all)}}`,
      )
      // DC 12 Strength check
      .replace(
        new RegExp(`\\bDC (\\d{1,2}) (${ability}) check\\b`, 'gi'),
        (all, dc, ab) => `[[/check ${abilities[ab.toLowerCase()]} ${dc}]]{${label(all)}}`,
      )
      // 7 (2d6 + 4) slashing damage
      .replace(
        new RegExp(
          `\\b(\\d{1,3}) \\((\\d{1,2}d\\d{1,3}(?:\\s*[+−–-]\\s*\\d{1,3})?)\\) (${damageTypes}) damage\\b`,
          'gi',
        ),
        (all, _avg, f, type) =>
          `[[/damage ${formula(f)} ${type.toLowerCase()} average]]{${label(all)}}`,
      )
      // regains 7 (2d4 + 2) hit points
      .replace(
        /\b(regains?) (\d{1,3}) \((\d{1,2}d\d{1,3}(?:\s*[+−–-]\s*\d{1,3})?)\) hit points\b/gi,
        (all, verb, avg, f) =>
          `${verb} [[/damage ${formula(f)} healing average]]{${label(avg + ' (' + f + ') hit points')}}`,
      )
      // the prone condition, is frightened …
      .replace(
        new RegExp(`(^|[^\\w&[{/])(${conditions})\\b(?![^{]*\\})`, 'g'),
        (all, before, cond) => `${before}&Reference[${cond}]{${cond}}`,
      )
  );
}

// The page's HTML with dnd5e enrichers in its text, outside tags, code and existing enrichers.
export function enrichDnd5e(html: string) {
  let skip = 0;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<(code|pre|a)\b/i.test(part)) skip++;
        else if (/^<\/(code|pre|a)>/i.test(part)) skip = Math.max(0, skip - 1);
        return part;
      }
      if (skip || !part.trim()) return part;
      // Leave content links (@UUID[…]{…}) and enrichers already there as they are.
      return part
        .split(/(@\w+\[[^\]]*\](?:\{[^}]*\})?|\[\[[^\]]*\]\](?:\{[^}]*\})?)/)
        .map((bit, i) => (i % 2 ? bit : enrichText(bit)))
        .join('');
    })
    .join('');
}
