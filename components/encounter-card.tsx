'use client';
import { useState } from 'react';
import { ChevronDown, Crosshair, DoorOpen, Heart, Shield, Swords, Users } from 'lucide-react';
import CreatureStats from './creature-stats';
import { dragHint, useFoundryDrag } from './foundry-drag';
import type { Campaign } from '../lib/campaign';
import type { EncounterCreature } from '../lib/combat';
import {
  difficulty,
  encounterXP,
  isPossible,
  scaleOptions,
  type Encounter,
  type Playbook,
} from '../lib/playbook';

function Combatant({
  creature,
  pb,
  defaultOpen,
  onBrowse,
  campaign,
}: {
  creature: EncounterCreature;
  pb: Playbook;
  defaultOpen: boolean;
  onBrowse?: (name: string) => void;
  campaign?: Campaign;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const drag = useFoundryDrag(campaign);
  const body = pb.statblocks.find((block) => block.id === creature.statblock)?.body || '',
    ac = body.match(/\b(?:AC|Armor Class)\b\**:?\**\s*(\d+)/)?.[1],
    hp = body.match(/\b(?:HP|Hit Points)\b\**:?\**\s*(\d+)/)?.[1];
  return (
    <li className="combatant">
      <button
        className="combatant-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        {...(drag ? { ...drag(creature), title: dragHint } : {})}
      >
        <span className="combatant-id">
          <span className="count-token">{creature.count}×</span>
          <span>
            <strong>{creature.name}</strong>
            <small>
              {creature.statblock ? 'Campaign profile' : 'Base creature'} · {creature.base}
            </small>
          </span>
        </span>
        <span className="combatant-chips">
          <span className="stat-chip cr">CR {creature.cr}</span>
          {ac && (
            <span className="stat-chip" title="Armor Class">
              <Shield size={12} aria-hidden="true" /> AC {ac}
            </span>
          )}
          {hp && (
            <span className="stat-chip" title="Hit points">
              <Heart size={12} aria-hidden="true" /> HP {hp}
            </span>
          )}
        </span>
        <span className="combatant-label">
          {open ? 'Hide stat block' : 'Stat block & abilities'}
          <ChevronDown size={15} aria-hidden="true" />
        </span>
      </button>
      {open && <CreatureStats creature={creature} pb={pb} onBrowse={onBrowse} />}
    </li>
  );
}
type Budget = ReturnType<typeof difficulty>;
const marks = [
  ['low', 'Low'],
  ['moderate', 'Moderate'],
  ['high', 'High'],
] as const;
// The fight's XP on a track of the party's 2024 budget: zones for Low, Moderate and High, ticks where each begins.
function XpMeter({ xp, budget }: { xp: number; budget: Budget }) {
  const top = Math.max(budget.high * 1.15, xp * 1.04) || 1,
    at = (v: number) => Math.min(100, (v / top) * 100).toFixed(1) + '%',
    band = budget.band.toLowerCase().replace(/\s/g, '-');
  return (
    <div className="xp-meter">
      <div
        className="xp-track"
        role="meter"
        aria-label="Encounter XP against the party’s 2024 budget"
        aria-valuemin={0}
        aria-valuemax={Math.round(top)}
        aria-valuenow={xp}
        aria-valuetext={xp + ' XP, ' + budget.band}
        style={
          {
            '--m': at(budget.moderate),
            '--h': at(budget.high),
            '--b': at(budget.high * 1.15),
          } as React.CSSProperties
        }
      >
        <span className={'xp-fill band-' + band} style={{ width: at(xp) }} />
        {marks.map(([k]) => (
          <i key={k} style={{ left: at(budget[k]) }} />
        ))}
      </div>
      <p className="xp-legend">
        <span>2024 party XP budget</span>
        {marks.map(([k, label]) => (
          <span key={k}>
            {label} <b>{budget[k]}</b>
          </span>
        ))}
      </p>
    </div>
  );
}
export default function EncounterCard({
  enc,
  pb,
  levels,
  defaultOpen = false,
  onBrowse,
  campaign,
}: {
  enc: Encounter;
  pb: Playbook;
  levels: number[];
  defaultOpen?: boolean;
  onBrowse?: (name: string) => void;
  // The campaign, so a creature's name can be dragged onto Foundry's map while its world is open.
  campaign?: Campaign;
}) {
  const xp = encounterXP(enc),
    budget = difficulty(xp, levels),
    possible = isPossible(pb, enc),
    scaling = scaleOptions(enc, levels);
  return (
    <article className={'encounter-card ' + (possible ? '' : 'blocked')}>
      <div className="section-title">
        <div>
          <span className="eyebrow">ENCOUNTER{possible ? '' : ' · NOT POSSIBLE NOW'}</span>
          <h3>
            <Swords size={16} />
            {enc.title}
          </h3>
        </div>
        <span className={'difficulty band-' + budget.band.toLowerCase().replace(/\s/g, '-')}>
          {budget.band === 'Unknown' ? xp + ' XP' : budget.band + ' · ' + xp + ' XP'}
        </span>
      </div>
      {levels.length > 0 && <XpMeter xp={xp} budget={budget} />}
      <dl className="encounter-notes">
        <dt>
          <Crosshair size={13} aria-hidden="true" /> Tactics
        </dt>
        <dd>{enc.tactics}</dd>
        <dt>
          <DoorOpen size={13} aria-hidden="true" /> Way out
        </dt>
        <dd>{enc.exit}</dd>
        <dt>
          <Users size={13} aria-hidden="true" /> Scaling
        </dt>
        <dd>{enc.scale}</dd>
      </dl>
      <ul className="creature-list">
        {enc.creatures.map((creature, i) => (
          <Combatant
            key={i + creature.name}
            creature={creature}
            pb={pb}
            defaultOpen={defaultOpen}
            onBrowse={onBrowse}
            campaign={campaign}
          />
        ))}
      </ul>
      {scaling.length > 0 && (
        <p className="scale-options">
          <strong>Retune the encounter</strong>{' '}
          {scaling
            .map(
              (option) =>
                option.band +
                ': ' +
                (option.delta > 0 ? '+' : '−') +
                Math.abs(option.delta) +
                ' ' +
                option.name,
            )
            .join(' · ')}
        </p>
      )}
    </article>
  );
}
