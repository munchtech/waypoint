'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Swords } from 'lucide-react';
import type { Campaign, Session } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { bestiaryOf, isHomebrew } from '../lib/homebrew';
import { difficulty, encounterXP, partyLevels } from '../lib/playbook';
import { sessionEncounters } from '../lib/combat';
import { jumped } from '../lib/scroll-place';
import { fightNotes, fightPlan, fightSections } from '../lib/session-notes';
import BookText from './book-text';
import type { SearchHit } from '../lib/campaign-search';
import EncounterCard from './encounter-card';
import CreatureStats from './creature-stats';
import RuleBody from './rule-body';
import { FoundryFight } from './foundry-live';
import { dragHint, ruleCreature, useFoundryDrag } from './foundry-drag';

export default function SessionCombat({
  campaign,
  session,
  target,
  from,
  onBrowse,
  onEdit,
}: {
  campaign: Campaign;
  session: Session;
  target: SearchHit | null;
  // The play or notes this fight was started from: the way back, and recording it when it is over.
  from?: {
    encounterId: string;
    play?: string;
    recorded?: boolean;
    back?: string;
    onBack: () => void;
    onRecord: () => void;
  };
  onBrowse: (name?: string) => void;
  // Opens a homebrew creature in the Rules library to edit.
  onEdit?: (id: string) => void;
}) {
  const memory = memoryOf(campaign),
    pb = memory.playbook,
    bestiary = bestiaryOf(memory),
    encounters = sessionEncounters(pb, session.id);
  const [selected, setSelected] = useState(
    target?.kind === 'Encounter' ? target.id : encounters[0]?.id || '',
  );
  const encounter = encounters.find((encounter) => encounter.id === selected) || encounters[0];
  const block =
    target?.kind === 'Creature'
      ? bestiary?.statblocks.find((block) => block.id === target.id)
      : undefined;
  const brief = pb?.briefs.find((brief) => brief.sessionId === session.id),
    levels = partyLevels(memory.roster, brief);
  // The guide's round-by-round notes for the fight chosen above. When the guide's fights can't be told apart by name,
  // all of them show, as before.
  const fights = fightPlan(session.plan),
    split =
      fightSections(fights).fights.length > 0 &&
      encounters.some((e) => fightNotes(fights, e.title)),
    shown = !fights ? '' : split && encounter ? fightNotes(fights, encounter.title) : fights;
  const drag = useFoundryDrag(campaign);
  const top = useRef<HTMLElement>(null),
    started = !!from && target?.kind === 'Encounter' && from.encounterId === target.id;
  // A fight started from the notes lands on the fight, not at the top of the desk.
  useEffect(() => {
    if (!started) return;
    const frame = requestAnimationFrame(() => {
      jumped();
      top.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [started]);
  const pinned = (session.ruleReferences || []).filter(
    (reference) => reference.kind === 'Creature',
  );
  return (
    <section className="session-combat" ref={top}>
      {from && from.encounterId === encounter?.id && (from.back || from.play) && (
        <div className="fight-from" role="group" aria-label="Where this fight started">
          {from.back && (
            <button className="button small" onClick={from.onBack}>
              <ArrowLeft size={14} />
              Back to {from.back}
            </button>
          )}
          {from.play && (
            <>
              <span>
                {from.recorded ? 'Recorded: ' : 'When the fight is over, record it: '}
                <strong>{from.play}</strong>
              </span>
              {!from.recorded && (
                <button className="button small primary" onClick={from.onRecord}>
                  <Check size={14} />
                  The party did this
                </button>
              )}
            </>
          )}
        </div>
      )}
      <div className="section-title">
        <div>
          <h3>
            <Swords size={18} />
            Combat reference
          </h3>
          <p>Encounter participants, stat blocks, attacks, abilities, and tactics.</p>
        </div>
        <button className="button" onClick={() => onBrowse()}>
          <BookOpen size={14} />
          Find a creature
        </button>
      </div>
      {encounter && (
        <FoundryFight
          key={'foundry-' + encounter.id}
          campaign={campaign}
          fight={encounter.id}
          title={encounter.title}
          where={encounter.where}
          creatures={encounter.creatures}
        />
      )}
      <div className="combat-columns">
        {fights && (
          <details className="paper fight-plan" open key={split ? encounter?.id : 'all'}>
            <summary>
              {split && encounter
                ? encounter.title + ', round by round'
                : 'Round by round, from the session guide'}
              <small>
                Setup, what they do each round, when they run. Click a creature for its stat block.
              </small>
            </summary>
            {shown ? (
              <BookText text={shown} linkEvery />
            ) : (
              <p className="muted">
                The session guide has no round-by-round notes for this fight. Its stat blocks and
                difficulty are beside this.
              </p>
            )}
          </details>
        )}
        <div className="combat-main">
          {block && (
            <section className="paper combat-target">
              <h3
                {...(drag
                  ? {
                      ...drag({
                        name: block.name,
                        statblock: block.id,
                        base: block.base,
                        cr: block.cr,
                      }),
                      title: dragHint,
                    }
                  : {})}
              >
                {block.name}
              </h3>
              <CreatureStats
                creature={{
                  name: block.name,
                  statblock: block.id,
                  base: block.base,
                  cr: block.cr,
                  count: 1,
                }}
                pb={bestiary}
                onBrowse={onBrowse}
              />
              {isHomebrew(block) && onEdit && (
                <button className="text-button" onClick={() => onEdit(block.id)}>
                  Edit in the Rules library
                </button>
              )}
            </section>
          )}
          {encounters.length > 0 && (
            <>
              <div className="encounter-picker" aria-label="Session encounters">
                {encounters.map((item) => {
                  const band = difficulty(encounterXP(item), levels).band;
                  return (
                    <button
                      key={item.id}
                      className={item === encounter ? 'selected' : ''}
                      aria-pressed={item === encounter}
                      onClick={() => setSelected(item.id)}
                    >
                      <strong>{item.title}</strong>
                      <small>
                        <Swords size={12} aria-hidden="true" />
                        {item.creatures.reduce((sum, creature) => sum + creature.count, 0)}{' '}
                        participants · {item.creatures.length} profiles
                      </small>
                      {band !== 'Unknown' && (
                        <span
                          className={'difficulty band-' + band.toLowerCase().replace(/ /g, '-')}
                        >
                          {band}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {encounter && pb && (
                <EncounterCard
                  key={encounter.id}
                  enc={encounter}
                  pb={pb}
                  levels={levels}
                  defaultOpen
                  onBrowse={onBrowse}
                  campaign={campaign}
                />
              )}
            </>
          )}
          {pinned.length > 0 && (
            <section className="paper">
              <h3>Pinned creature references</h3>
              {pinned.map((reference) => (
                <details key={reference.id} open>
                  <summary {...(drag ? { ...drag(ruleCreature(reference)), title: dragHint } : {})}>
                    {reference.name} · {reference.edition}
                  </summary>
                  <RuleBody body={reference.body} />
                  {reference.source === 'Homebrew' &&
                  onEdit &&
                  memory.homebrew?.some((b) => b.id === reference.id) ? (
                    <button className="text-button" onClick={() => onEdit(reference.id)}>
                      Edit in the Rules library
                    </button>
                  ) : (
                    <button className="text-button" onClick={() => onBrowse(reference.name)}>
                      Open full library entry
                    </button>
                  )}
                </details>
              ))}
            </section>
          )}
        </div>
      </div>
      {!encounters.length && !block && !pinned.length && !fights && (
        <div className="paper empty">
          <Swords size={28} />
          <h3>No encounter roster for this session</h3>
          <p>
            Creature references pinned from the rules library appear here. Prepared campaign
            encounters appear when their playbook is installed.
          </p>
          <button className="button" onClick={() => onBrowse()}>
            Browse creature stat blocks
          </button>
        </div>
      )}
    </section>
  );
}
