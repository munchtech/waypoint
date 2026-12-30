import MentionTextarea from '../components/mention-textarea';
import IdeaStarters, { sceneName } from '../components/idea-starters';
import { ArrowRight, ArrowUpRight, KeyRound, Sparkles, Undo2 } from 'lucide-react';
import type { Play } from '../lib/playbook';
import { useDeskContext } from './use-desk';

// Create an idea: what the DM needs that the plan doesn't have, written by Claude for one scene of the session.
export default function IdeaPanel({
  scene,
  onScene,
  play,
}: {
  // The scene the idea is for: the table's, unless the DM picks another here (which moves nothing).
  scene: string;
  onScene: (scene: string) => void;
  // The card open beside it, if there is one.
  play?: Play;
}) {
  const {
    ai,
    aiStatus,
    busy,
    campaign,
    session,
    setModal,
    kind,
    setKind,
    quick,
    setQuick,
    promptDraft,
    improvise,
  } = useDeskContext();
  return (
    <section className="improv-panel">
      <div className="section-title">
        <h3>
          <Sparkles size={18} />
          Create an idea
        </h3>
        <span className="spark-emblem">
          <Sparkles size={20} />
        </span>
      </div>
      <p>
        When the party goes off the map.
        <br />
        Make something that fits your world.
      </p>
      <div className={'inspiration-engine ' + (ai ? 'is-ready' : '')} aria-live="polite">
        <div>
          <span className={'dot ' + (!ai ? 'off' : '')} />
          <strong>
            {ai
              ? 'Claude is connected'
              : aiStatus.state === 'checking'
                ? 'Checking AI…'
                : 'Claude needs an API key'}
          </strong>
        </div>
        <p>
          {ai
            ? 'Uses your campaign and confirmed events.'
            : 'Add your Anthropic API key to create new ideas. Saved material is always available.'}
        </p>
        {ai && <small title={aiStatus.model}>{aiStatus.model}</small>}
        {!ai && aiStatus.state !== 'checking' && (
          <button className="button engine-start" onClick={() => setModal('data')}>
            <KeyRound size={14} />
            Add API key
          </button>
        )}
        <button className="engine-settings" onClick={() => setModal('data')}>
          {ai ? 'Model & key settings' : 'AI settings'}
          <ArrowUpRight size={12} />
        </button>
      </div>
      <div className="chips">
        {['DM response', 'NPC', 'Encounter', 'Location', 'Clue', 'Loot', 'Twist'].map((k) => (
          <button
            key={k}
            className={kind === k ? 'chosen' : ''}
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              if (k === 'Twist' && !quick)
                setQuick('Suggest a foreshadowed twist that builds on our confirmed events.');
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <IdeaStarters
        campaign={campaign}
        session={session}
        kind={kind}
        scene={scene}
        onScene={onScene}
        play={play}
        onPick={setQuick}
      />
      <label className="sr-only" htmlFor="quick-prompt">
        What do you need right now?
      </label>
      <MentionTextarea
        id="quick-prompt"
        value={quick}
        onChange={(e) => setQuick(e.target.value)}
        maxLength={10000}
        placeholder={
          kind === 'NPC'
            ? 'A nervous apothecary who knows more than they let on…'
            : `What kind of ${kind.toLowerCase()} do you need${scene ? ' for ' + sceneName(scene) : ''}?`
        }
        rows={4}
      />
      <div className="prompt-draft-status">
        <span>{promptDraft.failure ? 'Draft not saved' : 'Draft saved for this session'}</span>
        {promptDraft.canUndo && (
          <button onClick={promptDraft.undo}>
            <Undo2 size={12} />
            Restore previous prompt
          </button>
        )}
      </div>
      {promptDraft.failure && (
        <p role="alert" className="engine-error">
          {promptDraft.failure}
        </p>
      )}
      <button
        className="button primary full"
        disabled={!!busy || !quick.trim() || !ai}
        onClick={() => improvise(scene)}
      >
        <Sparkles size={15} />
        {busy === 'improvise'
          ? 'Writing…'
          : !ai
            ? 'Add an API key first'
            : `Generate ${kind === 'NPC' ? 'NPC' : kind.toLowerCase()}`}
        <ArrowRight size={15} />
      </button>
      <div className="context-line">
        <span className={'dot ' + (!ai ? 'off' : '')} />
        {ai ? 'Sent to Anthropic when you generate' : 'Add an API key above to generate'}
      </div>
    </section>
  );
}
