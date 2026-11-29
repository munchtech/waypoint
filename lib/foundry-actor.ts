// A Waypoint creature as a dnd5e NPC: its stat block (the adventure pack's markdown or the rules library's text) read
// into dnd5e system data, its traits and actions as items with their attacks, saves and damage, and a token that
// starts hostile and keeps its name and hit points from players. Items come in two shapes because dnd5e changed them:
// before 4.0 an item carries its attack, save and damage itself; from 4.0 on they are activities. Both go over and the
// module uses the one the world's dnd5e understands (lib/foundry-apply.ts).
export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type Size = 'tiny' | 'sm' | 'med' | 'lg' | 'huge' | 'grg';
export type ActionSection =
  | 'trait'
  | 'action'
  | 'bonus'
  | 'reaction'
  | 'legendary'
  | 'mythic'
  | 'lair';
type Movement = 'walk' | 'burrow' | 'climb' | 'fly' | 'swim';
type Sense = 'darkvision' | 'blindsight' | 'tremorsense' | 'truesight';
export type SheetAction = {
  name: string;
  section: ActionSection;
  text: string;
  attack?: {
    type: 'melee' | 'ranged';
    spell: boolean;
    bonus: number;
    reach: number | null;
    range: number | null;
    long: number | null;
  };
  save?: { ability: AbilityKey; dc: number; half: boolean };
  damage: { formula: string; type: string }[];
  recharge?: number;
  perDay?: number;
  cost?: number;
};
export type CreatureSheet = {
  size: Size;
  type: string;
  subtype: string;
  swarm: Size | '';
  alignment: string;
  cr: number | null;
  pb: number;
  ac: number | null;
  hp: number | null;
  hpFormula: string;
  movement: Partial<Record<Movement, number>>;
  hover: boolean;
  abilities: Partial<Record<AbilityKey, number>>;
  saves: Partial<Record<AbilityKey, number>>;
  // dnd5e skill key → the stat block's total bonus.
  skills: Record<string, number>;
  init: number | null;
  senses: Partial<Record<Sense, number>>;
  passive: number | null;
  languages: string[];
  languageNotes: string;
  dr: string[];
  di: string[];
  dv: string[];
  ci: string[];
  nonmagical: boolean;
  legendary: number | null;
  legendaryResistance: number | null;
  actions: SheetAction[];
};
export type Dnd5eItem = {
  _id: string;
  name: string;
  type: 'feat';
  system: Record<string, unknown>;
  flags: { world: { waypoint: string } };
};
export type Dnd5eActor = {
  system: Record<string, unknown>;
  items: { v3: Dnd5eItem[]; v4: Dnd5eItem[] };
  token: Record<string, unknown>;
};

export const abilityKeys: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const abilityNames: Record<string, AbilityKey> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};
const skillKeys: Record<string, [string, AbilityKey]> = {
  acrobatics: ['acr', 'dex'],
  'animal handling': ['ani', 'wis'],
  arcana: ['arc', 'int'],
  athletics: ['ath', 'str'],
  deception: ['dec', 'cha'],
  history: ['his', 'int'],
  insight: ['ins', 'wis'],
  intimidation: ['itm', 'cha'],
  investigation: ['inv', 'int'],
  medicine: ['med', 'wis'],
  nature: ['nat', 'int'],
  perception: ['prc', 'wis'],
  performance: ['prf', 'cha'],
  persuasion: ['per', 'cha'],
  religion: ['rel', 'int'],
  'sleight of hand': ['slt', 'dex'],
  stealth: ['ste', 'dex'],
  survival: ['sur', 'wis'],
};
const skillAbility = Object.fromEntries(Object.values(skillKeys)) as Record<string, AbilityKey>;
export const damageTypes = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
];
export const conditionTypes = [
  'blinded',
  'charmed',
  'deafened',
  'diseased',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
];
const sizeNames: Record<string, Size> = {
  tiny: 'tiny',
  small: 'sm',
  medium: 'med',
  large: 'lg',
  huge: 'huge',
  gargantuan: 'grg',
};
const tokenSide: Record<Size, number> = { tiny: 0.5, sm: 1, med: 1, lg: 2, huge: 3, grg: 4 };
const creatureTypes = [
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead',
];
const languageKeys: Record<string, string> = {
  common: 'common',
  dwarvish: 'dwarvish',
  elvish: 'elvish',
  giant: 'giant',
  gnomish: 'gnomish',
  goblin: 'goblin',
  halfling: 'halfling',
  orc: 'orc',
  abyssal: 'abyssal',
  celestial: 'celestial',
  draconic: 'draconic',
  'deep speech': 'deep',
  infernal: 'infernal',
  primordial: 'primordial',
  sylvan: 'sylvan',
  undercommon: 'undercommon',
  druidic: 'druidic',
  "thieves' cant": 'cant',
  'common sign language': 'sign',
};
const alignmentCodes: Record<string, string> = {
  L: 'Lawful',
  N: 'Neutral',
  C: 'Chaotic',
  G: 'Good',
  E: 'Evil',
  U: 'Unaligned',
  A: 'Any alignment',
};
const sectionNames: Record<string, ActionSection> = {
  traits: 'trait',
  actions: 'action',
  'bonus actions': 'bonus',
  reactions: 'reaction',
  'legendary actions': 'legendary',
  'mythic actions': 'mythic',
  'lair actions': 'lair',
  spellcasting: 'trait',
};

// Markdown emphasis and typographic marks off, so the patterns below see plain words.
const plain = (s: string) =>
  s
    .replace(/\*+/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[−–—]/g, (d) => (d === '−' ? '-' : '–'))
    .trim();
const num = (s: string | undefined) => (s === undefined ? null : Number(s.replace(/\s+/g, '')));
const crPb = (cr: number | null) => (cr === null ? 2 : Math.max(2, Math.floor((cr - 1) / 4) + 2));
function crOf(cr: string): number | null {
  const t = cr.trim(),
    frac = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null;
  return /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : null;
}
const words = (text: string, from: string[]) => {
  const have = new Set(text.toLowerCase().match(/[a-z]+/g) || []);
  return from.filter((w) => have.has(w));
};

// The actions in a stat block, from the pack's "**Actions**" lists ("- ***Name.*** text") or the rules library's
// sections ("Actions" then a name line and its text).
function readActions(body: string, sections: Map<string, string>) {
  const out: SheetAction[] = [];
  let intro = '';
  const push = (section: ActionSection, rawName: string, text: string) => {
    const action = readAction(section, rawName, text);
    if (action) out.push(action);
  };
  let section: ActionSection | null = null;
  let current: { name: string; text: string } | null = null;
  const close = () => {
    if (section && current) push(section, current.name, current.text);
    current = null;
  };
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    // Any bold label ends a list; only the action ones start one.
    const head = line.match(/^\*\*([^*]+?)\*\*\s*(.*)$/);
    if (head) {
      close();
      section = sectionNames[head[1].trim().toLowerCase()] || null;
      if (section && head[2]) intro += ' ' + head[2];
      continue;
    }
    if (!section || !line) continue;
    const item = line.match(/^[-•]\s*\*\*\*(.+?)\*\*\*\s*(.*)$/);
    if (item) {
      close();
      current = { name: item[1], text: item[2] };
    } else if (current) current.text += '\n' + line.replace(/^[-•]\s*/, '');
    else if (section === 'legendary') intro += ' ' + line;
  }
  close();
  if (out.length) return { actions: out, intro };
  // The rules library: a name line (short, no closing stop) starts an entry; other lines belong to the one before.
  for (const [label, text] of sections) {
    const sec = sectionNames[label];
    if (!sec) continue;
    let entry: { name: string; text: string } | null = null;
    const lines = text.split('\n').map((l) => l.trim());
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const isName =
        line.length <= 80 && !/[.:;,!?]$/.test(line) && !/[•:]/.test(line) && i < lines.length - 1;
      if (isName) {
        if (entry) push(sec, entry.name, entry.text);
        entry = { name: line, text: '' };
      } else if (entry) entry.text += (entry.text ? '\n' : '') + line;
      else if (sec === 'legendary') intro += ' ' + line;
    }
    if (entry) push(sec, entry.name, entry.text);
  }
  return { actions: out, intro };
}

function readAction(section: ActionSection, rawName: string, text: string): SheetAction | null {
  let name = plain(rawName).replace(/\.$/, '').trim();
  if (!name) return null;
  const action: SheetAction = { name, section, text: text.trim(), damage: [] };
  const recharge = name.match(/\s*\(Recharge\s*(\d)(?:\s*[–-]\s*6)?\)/i);
  if (recharge) action.recharge = Number(recharge[1]);
  const perDay = name.match(/\s*\((\d+)\/Day(?:\s+each)?\)/i);
  if (perDay) action.perDay = Number(perDay[1]);
  const cost = name.match(/\s*\(Costs\s+(\d+)\s+Actions?\)/i);
  if (cost) action.cost = Number(cost[1]);
  for (const m of [recharge, perDay, cost]) if (m) name = name.replace(m[0], '');
  action.name = name.trim().replace(/\.$/, '') || action.name;
  const t = plain(text).replace(/\n/g, ' ');
  const sentence = (from: number) => {
    const rest = t.slice(from),
      end = rest.search(/\.(\s|$)/);
    return end < 0 ? rest : rest.slice(0, end);
  };
  const damageIn = (segment: string) => {
    const parts: SheetAction['damage'] = [];
    const re = /(\bor\s+)?\b(\d+)(?:\s*\(([^)]+)\))?\s+([A-Za-z]+)\s+damage\b/gi;
    for (let m = re.exec(segment); m; m = re.exec(segment)) {
      if (m[1]) continue;
      const type = m[4].toLowerCase();
      parts.push({
        formula: (m[3] || m[2]).replace(/\s+/g, ' ').trim(),
        type: damageTypes.includes(type) ? type : '',
      });
    }
    return parts;
  };
  const atk = t.match(
    /\b(Melee or Ranged|Melee|Ranged)\s+(?:(Weapon|Spell)\s+)?Attack(?:\s+Roll)?:\s*([+-])\s*(\d+)/i,
  );
  if (atk) {
    const reach = t.match(/\breach\s+(\d+)\s*ft/i),
      range = t.match(/\brange\s+(\d+)(?:\/(\d+))?\s*ft/i);
    action.attack = {
      type: /^ranged$/i.test(atk[1]) ? 'ranged' : 'melee',
      spell: /spell/i.test(atk[2] || '') || /spell attack/i.test(t),
      bonus: Number(atk[3] + atk[4]),
      reach: reach ? Number(reach[1]) : null,
      range: range ? Number(range[1]) : null,
      long: range && range[2] ? Number(range[2]) : null,
    };
    const hit = t.search(/\bHit:\s*/);
    if (hit >= 0) action.damage = damageIn(sentence(hit));
  }
  const save =
    t.match(
      /\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+Saving Throw:\s*DC\s*(\d+)/i,
    ) ||
    t.match(
      /\bDC\s*(\d+)\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+saving throw/i,
    );
  if (save) {
    const dcFirst = /^\d+$/.test(save[1]);
    action.save = {
      ability: abilityNames[(dcFirst ? save[2] : save[1]).toLowerCase()],
      dc: Number(dcFirst ? save[1] : save[2]),
      half: /Success:\s*Half damage|half as much damage/i.test(t),
    };
    if (!action.attack) {
      const fail = t.search(/\b(?:First\s+)?Fail(?:ure|ed Save):\s*/i);
      action.damage = damageIn(sentence(fail >= 0 ? fail : save.index || 0));
    }
  }
  if (!action.attack && !action.save && section !== 'trait') action.damage = damageIn(t);
  return action;
}

// The stat block read into numbers and lists. `summary` is the rules library's fact line ("Medium humanoid · CR 1/2").
export function creatureSheet(block: {
  body: string;
  cr: string;
  summary?: string;
}): CreatureSheet {
  const body = block.body.replace(/\r/g, '');
  // The rules library's sections: a label line, then its text, between blank lines.
  const sections = new Map<string, string>();
  for (const part of body.split(/\n\s*\n/)) {
    const lines = part.split('\n'),
      head = lines[0].trim();
    if (lines.length > 1 && /^[A-Z][a-z]+(?: [a-z]+)*$/.test(head))
      sections.set(head.toLowerCase(), lines.slice(1).join('\n').trim());
  }
  const inline = (label: string) => {
    const m = body.match(new RegExp('\\*\\*' + label + '\\*\\*\\s*([^·\\n]*)', 'i'));
    return m ? plain(m[1]) : '';
  };
  const field = (pack: string[], rules: string[]) =>
    [...pack.map(inline), ...rules.map((r) => plain(sections.get(r) || '').replace(/\n/g, ', '))]
      .filter(Boolean)
      .join('; ');
  const firstLine = plain(body.split('\n')[0] || '');
  const head = block.summary || firstLine;
  const kind = head.match(
    /\b(Tiny|Small|Medium|Large|Huge|Gargantuan)\b(?:\s+or\s+[A-Za-z]+)?\s+(?:(Swarm)\s+of\s+(Tiny|Small|Medium|Large|Huge)\s+)?([A-Za-z]+)(?:\s*\(([^)]*)\))?/i,
  );
  let type = kind ? kind[4].toLowerCase() : '';
  if (!creatureTypes.includes(type) && creatureTypes.includes(type.replace(/s$/, '')))
    type = type.replace(/s$/, '');
  let alignment = '';
  const packAlign = firstLine.match(/^[^,·]+,\s*([^·]+?)\s*(?:·|$)/);
  if (packAlign && !block.summary) alignment = packAlign[1];
  else if (sections.has('alignment')) {
    const bits = (sections.get('alignment') || '').split(/[\s,]+/).filter(Boolean);
    alignment = bits.every((b) => alignmentCodes[b])
      ? bits.map((b) => alignmentCodes[b]).join(' ')
      : bits.join(' ');
  }
  const cr = crOf(block.cr);
  const pbMatch = body.match(/\bPB\s*\+(\d+)/);
  const ac = (inline('AC') || plain(sections.get('armor class') || '')).match(/\d{1,2}/);
  const hpText = inline('HP') || plain(sections.get('hit points') || '');
  const hp = hpText.match(/^(\d{1,4})\b\s*(?:\(([^)]*)\))?/);
  const movement: CreatureSheet['movement'] = {};
  const speed = field(['Speed'], ['speed']);
  for (const piece of speed.split(/[,;]/)) {
    const label = piece.match(/\b(walk|burrow|climb|fly|swim)\b/i),
      n = piece.match(/(\d+)/);
    if (!n) continue;
    const k = (label ? label[1].toLowerCase() : 'walk') as Movement;
    if (movement[k] === undefined) movement[k] = Number(n[1]);
  }
  const abilities: CreatureSheet['abilities'] = {};
  const table = body.match(
    /^\|\s*STR\s*\|\s*DEX\s*\|\s*CON\s*\|\s*INT\s*\|\s*WIS\s*\|\s*CHA\s*\|.*$/im,
  );
  if (table) {
    const row = body
      .slice(table.index! + table[0].length)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('|') && !/^\|[\s|:-]+\|?$/.test(l))[0];
    (row || '')
      .split('|')
      .slice(1, 7)
      .forEach((cell, i) => {
        const v = cell.match(/^\s*(\d{1,2})\b/);
        if (v) abilities[abilityKeys[i]] = Number(v[1]);
      });
  } else
    for (const k of abilityKeys) {
      const v = body.match(new RegExp('\\b' + k.toUpperCase() + '\\s+(\\d{1,2})\\b'));
      if (v) abilities[k] = Number(v[1]);
    }
  const saves: CreatureSheet['saves'] = {};
  const saveText = field(['Saving Throws'], ['saving throws']);
  const saveRe = /\b(str|dex|con|int|wis|cha)[a-z]*\b[:\s]*([+-])\s*(\d+)/gi;
  for (let m = saveRe.exec(saveText); m; m = saveRe.exec(saveText))
    saves[m[1].toLowerCase() as AbilityKey] = Number(m[2] + m[3]);
  const skills: Record<string, number> = {};
  const skillText = field(['Skills'], ['skills']);
  const skillRe = /([A-Za-z][A-Za-z' ]*?)[:\s]+([+-])\s*(\d+)/g;
  for (let m = skillRe.exec(skillText); m; m = skillRe.exec(skillText)) {
    const s = skillKeys[m[1].trim().toLowerCase()];
    if (s) skills[s[0]] = Number(m[2] + m[3]);
  }
  const senses: CreatureSheet['senses'] = {};
  const senseText = field(['Senses'], ['senses']);
  const senseRe = /\b(darkvision|blindsight|tremorsense|truesight)\D*?(\d+)/gi;
  for (let m = senseRe.exec(senseText); m; m = senseRe.exec(senseText))
    senses[m[1].toLowerCase() as Sense] = Number(m[2]);
  const passive =
    senseText.match(/passive perception\D*(\d+)/i) ||
    plain(sections.get('passive perception') || '').match(/(\d+)/);
  const init = inline('Initiative').match(/^([+-])\s*(\d+)/);
  const langs: string[] = [],
    notes: string[] = [];
  for (const piece of field(['Languages'], ['languages']).split(/[,;]/)) {
    const p = piece.trim();
    if (!p || p === '—' || p === '-' || /^none$/i.test(p)) continue;
    const k = languageKeys[p.toLowerCase()];
    if (k) langs.push(k);
    else notes.push(p);
  }
  const immune = field(['Immunities', 'Damage Immunities'], ['damage immunities']);
  const condImmune = field(['Immunities', 'Condition Immunities'], ['condition immunities']);
  const resist = field(['Resistances', 'Damage Resistances'], ['resistances']);
  const vulnerable = field(['Vulnerabilities', 'Damage Vulnerabilities'], ['vulnerabilities']);
  const { actions, intro } = readActions(body, sections);
  const legendary =
    (intro + ' ' + body).match(/Legendary Action Uses:?\s*(\d+)/i) ||
    (intro + ' ' + body).match(/can take (\d+) legendary actions/i);
  const legres = actions.find((a) => /^Legendary Resistance/i.test(a.name) && a.perDay);
  return {
    size: (kind && sizeNames[kind[1].toLowerCase()]) || 'med',
    type: creatureTypes.includes(type) ? type : '',
    subtype: kind && kind[5] ? kind[5].trim() : '',
    swarm: kind && kind[2] ? sizeNames[kind[3].toLowerCase()] || '' : '',
    alignment: alignment.trim(),
    cr,
    pb: pbMatch ? Number(pbMatch[1]) : crPb(cr),
    ac: ac ? Number(ac[0]) : null,
    hp: hp ? Number(hp[1]) : null,
    hpFormula: (hp?.[2] || '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(\d+d\d+)\s*([+-])\s*/, '$1 $2 '),
    movement,
    hover: /hover/i.test(speed),
    abilities,
    saves,
    skills,
    init: init ? num(init[1] + init[2]) : null,
    senses,
    passive: passive ? Number(passive[1]) : null,
    languages: langs,
    languageNotes: notes.join('; '),
    dr: words(resist, damageTypes),
    di: words(immune, damageTypes),
    dv: words(vulnerable, damageTypes),
    ci: words(condImmune, conditionTypes),
    nonmagical: /nonmagical/i.test(resist + immune),
    legendary: legendary ? Number(legendary[1]) : null,
    legendaryResistance: legres?.perDay ?? null,
    actions,
  };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
// "1d6 + 2" as dnd5e's dice fields when it fits them, else as a formula of its own.
function damagePart(d: { formula: string; type: string }) {
  const m = d.formula.match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/);
  const types = d.type ? [d.type] : [];
  if (m)
    return {
      number: Number(m[1]),
      denomination: Number(m[2]),
      bonus: m[3] ? (m[3] === '-' ? '-' : '') + m[4] : '',
      types,
      custom: { enabled: false, formula: '' },
    };
  return {
    number: null,
    denomination: null,
    bonus: '',
    types,
    custom: { enabled: true, formula: d.formula },
  };
}

// The NPC's system data, items and token. `id` makes the items' and activities' ids (the same every time for the same
// creature), `html` turns an action's text into Foundry HTML.
export function dnd5eActor(
  sheet: CreatureSheet,
  name: string,
  opts: { id: (key: string) => string; html: (text: string) => string },
): Dnd5eActor {
  const pb = sheet.pb,
    mod = (k: AbilityKey) => Math.floor(((sheet.abilities[k] ?? 10) - 10) / 2);
  const abilities: Record<string, Record<string, unknown>> = {};
  for (const k of abilityKeys) {
    const a: Record<string, unknown> = {};
    if (sheet.abilities[k] !== undefined) a.value = sheet.abilities[k];
    const save = sheet.saves[k];
    if (save !== undefined) {
      a.proficient = 1;
      const off = save - mod(k) - pb;
      if (off) a.bonuses = { check: '', save: String(off) };
    }
    abilities[k] = a;
  }
  const skills: Record<string, Record<string, unknown>> = {};
  for (const [key, total] of Object.entries(sheet.skills)) {
    const base = mod(skillAbility[key]),
      value = Math.max(0, Math.min(2, Math.round((total - base) / pb))),
      off = total - base - value * pb;
    skills[key] = {
      value,
      ability: skillAbility[key],
      bonuses: { check: off ? String(off) : '', passive: '' },
    };
  }
  if (sheet.passive !== null) {
    const prc = skills.prc as { value: number; bonuses: Record<string, string> } | undefined;
    const off = sheet.passive - 10 - (sheet.skills.prc ?? mod('wis'));
    if (off)
      skills.prc = prc
        ? { ...prc, bonuses: { ...prc.bonuses, passive: String(off) } }
        : { value: 0, ability: 'wis', bonuses: { check: '', passive: String(off) } };
  }
  const attributes: Record<string, unknown> = {
    movement: { ...sheet.movement, units: 'ft', hover: sheet.hover },
    senses: { ...sheet.senses, units: 'ft', special: '' },
  };
  if (sheet.ac !== null) attributes.ac = { flat: sheet.ac, calc: 'flat' };
  if (sheet.hp !== null)
    attributes.hp = { value: sheet.hp, max: sheet.hp, formula: sheet.hpFormula };
  if (sheet.init !== null && sheet.init !== mod('dex'))
    attributes.init = { ability: '', bonus: String(sheet.init - mod('dex')) };
  const details: Record<string, unknown> = {
    type: { value: sheet.type, subtype: sheet.subtype, swarm: sheet.swarm, custom: '' },
    alignment: sheet.alignment,
  };
  if (sheet.cr !== null) details.cr = sheet.cr;
  const resources: Record<string, unknown> = {};
  if (sheet.legendary)
    resources.legact = { value: sheet.legendary, max: sheet.legendary, spent: 0 };
  if (sheet.legendaryResistance)
    resources.legres = {
      value: sheet.legendaryResistance,
      max: sheet.legendaryResistance,
      spent: 0,
    };
  const system = {
    abilities,
    attributes,
    details,
    skills,
    resources,
    traits: {
      size: sheet.size,
      di: { value: sheet.di, bypasses: sheet.nonmagical ? ['mgc'] : [], custom: '' },
      dr: { value: sheet.dr, bypasses: sheet.nonmagical ? ['mgc'] : [], custom: '' },
      dv: { value: sheet.dv, bypasses: [], custom: '' },
      ci: { value: sheet.ci, custom: '' },
      languages: { value: sheet.languages, custom: sheet.languageNotes },
    },
  };
  const v3: Dnd5eItem[] = [],
    v4: Dnd5eItem[] = [];
  const seen = new Set<string>();
  sheet.actions.forEach((a, n) => {
    let key = 'item:' + a.section + ':' + slug(a.name);
    if (seen.has(key)) key += ':' + n;
    seen.add(key);
    const _id = opts.id(key),
      flags = { world: { waypoint: key } },
      description = { value: opts.html(a.text) },
      type = { value: 'monster', subtype: '' },
      activation = a.section === 'trait' ? '' : a.section,
      cost = activation ? a.cost || 1 : null,
      atk = a.attack,
      melee = atk?.type === 'melee',
      distance = atk ? (melee ? (atk.reach ?? 5) : atk.range) : null;
    // dnd5e before 4.0: the item is the attack.
    const old: Record<string, unknown> = {
      description,
      type,
      activation: { type: activation, cost, condition: '' },
      damage: { parts: a.damage.map((d) => [d.formula, d.type]), versatile: '' },
    };
    if (atk) {
      old.actionType = atk.spell ? (melee ? 'msak' : 'rsak') : melee ? 'mwak' : 'rwak';
      old.attack = { bonus: String(atk.bonus), flat: true };
      old.attackBonus = String(atk.bonus);
      old.range = { value: distance, long: melee ? null : atk.long, units: 'ft' };
    } else if (a.save) old.actionType = 'save';
    else if (a.damage.length) old.actionType = 'other';
    if (a.save) old.save = { ability: a.save.ability, dc: a.save.dc, scaling: 'flat' };
    if (a.perDay) old.uses = { value: a.perDay, max: String(a.perDay), per: 'day' };
    if (a.recharge) old.recharge = { value: a.recharge, charged: true };
    v3.push({ _id, name: a.name, type: 'feat', system: old, flags });
    // dnd5e 4.0 and newer: activities on the item.
    const limited = !!(a.perDay || a.recharge);
    const base = (i: number, kind: string) => ({
      _id: opts.id(key + ':activity:' + i),
      type: kind,
      activation: { type: activation, value: cost, condition: '' },
      consumption: { targets: limited ? [{ type: 'itemUses', target: '', value: '1' }] : [] },
    });
    const activities: Record<string, unknown>[] = [];
    if (activation) {
      if (atk)
        activities.push({
          ...base(activities.length, 'attack'),
          attack: {
            bonus: String(atk.bonus),
            flat: true,
            type: { value: atk.type, classification: atk.spell ? 'spell' : 'weapon' },
          },
          damage: { includeBase: false, parts: a.damage.map(damagePart) },
          range: { override: true, value: distance === null ? '' : String(distance), units: 'ft' },
        });
      if (a.save)
        activities.push({
          ...base(activities.length, 'save'),
          save: { ability: [a.save.ability], dc: { calculation: '', formula: String(a.save.dc) } },
          damage: {
            onSave: a.save.half ? 'half' : 'none',
            parts: atk ? [] : a.damage.map(damagePart),
          },
        });
      if (!atk && !a.save)
        activities.push(
          a.damage.length
            ? { ...base(0, 'damage'), damage: { parts: a.damage.map(damagePart) } }
            : base(0, 'utility'),
        );
    }
    const system: Record<string, unknown> = {
      description,
      type,
      activities: Object.fromEntries(activities.map((x) => [x._id as string, x])),
    };
    if (a.perDay)
      system.uses = {
        max: String(a.perDay),
        spent: 0,
        recovery: [{ period: 'day', type: 'recoverAll' }],
      };
    else if (a.recharge)
      system.uses = {
        max: '1',
        spent: 0,
        recovery: [{ period: 'recharge', formula: String(a.recharge), type: 'recoverAll' }],
      };
    v4.push({ _id, name: a.name, type: 'feat', system, flags });
  });
  const side = tokenSide[sheet.size];
  // Hostile, and only the GM sees its name and hit points on hover.
  const token = {
    name,
    displayName: 20,
    displayBars: 20,
    disposition: -1,
    actorLink: false,
    appendNumber: false,
    bar1: { attribute: 'attributes.hp' },
    width: side,
    height: side,
  };
  return { system, items: { v3, v4 }, token };
}
