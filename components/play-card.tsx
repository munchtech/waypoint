'use client';
import {
  Zap,
  Check,
  ChevronRight,
  GitBranch,
  MessageCircle,
  Compass,
  Swords,
  Dices,
  Lock,
  ArrowRight,
  Scale,
} from 'lucide-react';
import InlineMarks from './inline-marks';
import { plainPreview } from '../lib/plain-text';
import {
  blockers,
  resolveEffects,
  ringsBell,
  tollWeight,
  valueLabel,
  flagLabel,
  type Play,
  type Playbook,
} from '../lib/playbook';
const icons = { Roleplay: MessageCircle, Exploration: Compass, Combat: Swords, Mischief: Dices };

// The changes a play would make, phrased against the current state ("Ossa's Heart → Court custody").
function EffectChips({ pb, play }: { pb?: Playbook; play: Play }) {
  if (!pb || !play.effects?.length) return null;
  const changes = resolveEffects(pb, play.effects);
  if (!changes.length) return <p className="tiny muted">Its world changes are already true.</p>;
  return (
    <ul className="effect-chips" aria-label="World changes if this happens">
      {changes.map((c) => (
        <li key={c.flag}>
          <span>{flagLabel(pb, c.flag)}</span>
          <ArrowRight size={11} aria-hidden="true" />
          <strong>{valueLabel(pb, c.flag, c.to)}</strong>
        </li>
      ))}
    </ul>
  );
}

// On a play that rings a bell: how heavy its Toll is now, from the bells the table has recorded as rung (World wiki → 2.7 The Toll).
function TollWeight({ pb }: { pb: Playbook }) {
  const w = tollWeight(pb);
  return (
    <p className="play-toll">
      <strong>Toll weight now: {w.weight}</strong>{' '}
      {w.rung === 0
        ? 'No regional bell has been rung yet.'
        : w.rung === 1
          ? 'One regional bell has been rung.'
          : w.rung + ' regional bells have been rung.'}{' '}
      Warn of the kind and the weight, never exactly what; you choose the loss after it rings.
    </p>
  );
}

// One prepared play: what to say, what to do, the 2024 rules involved, and what it changes now and later.
// `onQuick` records the play at once (its world changes and a chronicle line) without the review dialog.
export default function PlayCard({
  play,
  pb,
  open,
  onToggle,
  onPlayed,
  onQuick,
  label,
  recorded,
  onAdapt,
}: {
  play: Play;
  pb?: Playbook;
  open: boolean;
  onToggle: () => void;
  onPlayed: (play: Play) => void;
  onQuick?: (play: Play) => void;
  label?: string;
  recorded?: boolean;
  onAdapt?: () => void;
}) {
  const Icon = icons[play.style],
    blocked = pb ? blockers(pb, play.when) : [];
  return (
    <article
      className={'branch play-card ' + (open ? 'open ' : '') + (blocked.length ? 'blocked' : '')}
    >
      <button className="branch-head" aria-expanded={open} onClick={onToggle}>
        <span className={'branch-icon style-' + play.style}>
          <Icon size={19} />
        </span>
        <span className="branch-heading">
          <span className="branch-meta">
            {label || (play.origin === 'playbook' ? 'Playbook' : 'Path')}
            <i /> {play.style}
          </span>
          {/* Imported choices are often written lower case ("hand over the tongue"); show them as titles. */}
          <strong>{play.title.charAt(0).toUpperCase() + play.title.slice(1)}</strong>
          {!open && play.response && (
            <span className="play-preview">{plainPreview(play.response, 150)}</span>
          )}
          <span className="branch-priority">
            {recorded ? (
              <>
                <Check size={12} /> Recorded in chronicle
              </>
            ) : blocked.length ? (
              <>
                <Lock size={12} /> Not possible now
              </>
            ) : (
              play.likelihood
            )}
          </span>
        </span>
        <ChevronRight className="branch-chevron" size={18} />
      </button>
      {open && (
        <div className="branch-body">
          {blocked.length > 0 && (
            <p className="play-blocked">
              <Lock size={14} />
              Not possible now: {blocked.join('; ')}.
            </p>
          )}
          <p className="why">
            <InlineMarks text={play.why} />
          </p>
          {play.tells && (
            <p className="play-tells">
              <strong>You’ll see it coming</strong> <InlineMarks text={play.tells} />
            </p>
          )}
          {play.readAloud && (
            <div className="read-aloud">
              <span className="eyebrow">
                <MessageCircle size={12} /> SOMETHING TO SAY
              </span>
              <blockquote>
                <InlineMarks text={play.readAloud} />
              </blockquote>
            </div>
          )}
          <div className="response-grid">
            <div>
              <h4>Your next move</h4>
              <p>
                <InlineMarks text={play.response} />
              </p>
            </div>
            <div>
              <h4>What changes</h4>
              <p>
                <InlineMarks text={play.consequence} />
              </p>
            </div>
          </div>
          {play.rules && (
            <p className="play-rules">
              <Scale size={14} />
              <span>
                <strong>2024 rules</strong> {play.rules}
              </span>
            </p>
          )}
          {play.later && (
            <p className="play-later">
              <GitBranch size={14} />
              <span>
                <strong>Down the line</strong> <InlineMarks text={play.later} />
              </span>
            </p>
          )}
          <EffectChips pb={pb} play={play} />
          {pb && ringsBell(play) && <TollWeight pb={pb} />}
          {play.fallback && (
            <div className="fallback">
              <GitBranch size={15} />
              <p>
                <strong>If things go sideways</strong> <InlineMarks text={play.fallback} />
              </p>
            </div>
          )}
          <div className="branch-bottom">
            <span>{play.origin === 'playbook' ? 'Playbook' : 'Suggested'}</span>
            <span className="play-actions">
              {onAdapt && (
                <button className="text-button" onClick={onAdapt}>
                  Adapt response
                </button>
              )}
              {onQuick && (
                <button
                  className="button small quick-record"
                  title="Record it now: apply its world changes and add a chronicle line, no review"
                  onClick={() => onQuick(play)}
                >
                  <Zap size={14} />
                  Quick record
                </button>
              )}
              <button className="button small" onClick={() => onPlayed(play)}>
                <Check size={14} />
                {recorded ? 'Add another outcome' : 'The party did this'}
              </button>
            </span>
          </div>
        </div>
      )}
    </article>
  );
}
