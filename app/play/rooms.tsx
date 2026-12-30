import { lazy, Suspense, useEffect, useState } from 'react';
import BookText from '../../components/book-text';
import type { PlayLinks } from '../../components/book-text-render';
import SessionPaths from '../../components/session-paths';
import TableCoach from '../../components/table-coach';
import type { Branch } from '../../lib/campaign';
import { jumpToHeading } from '../../lib/plan-jump';
import { guideSections, planParts } from '../../lib/session-notes';
import { ViewLoading } from '../desk-shared';
import IdeaPanel from '../idea-panel';
import { Nearby, PinnedIdea } from '../nearby';
import SessionLog from '../session-log';
import { useDeskContext } from '../use-desk';
import { usePlanGuide } from '../use-plan-guide';
import { rooms } from '../use-play';
const SessionCombat = lazy(() => import('../../components/session-combat'));

// The parts of the desk the Play screen shows as they are: tonight's fights, every card, the log, Quick help, the whole
// of the notes and what is pinned.

function Fights({ onClose }: { onClose: () => void }) {
  const {
      campaign,
      session,
      targetHit,
      fightFrom,
      fought,
      live,
      quickRecord,
      openWorkspace,
      navigate,
    } = useDeskContext(),
    card = session.branches.find((b) => b.id === fightFrom?.playId);
  return (
    <Suspense fallback={<ViewLoading />}>
      <SessionCombat
        key={campaign.id + session.id + (targetHit?.id || '')}
        campaign={campaign}
        session={session}
        target={targetHit}
        from={
          fightFrom
            ? {
                encounterId: fightFrom.encounterId,
                play: card?.title,
                recorded: campaign.events.some((e) => e.branchId === card?.id),
                onBack: onClose,
                onRecord: () => {
                  if (card) quickRecord(card);
                },
              }
            : undefined
        }
        onFought={live ? fought : undefined}
        onBrowse={(name) =>
          openWorkspace({
            id: '',
            kind: 'Rule',
            title: name || '',
            body: '',
            status: 'Creature lookup',
            date: '',
            score: 0,
          })
        }
        onEdit={(id) =>
          navigate('Rules library', {
            id,
            kind: 'Creature',
            title: '',
            body: '',
            status: 'Homebrew',
            date: '',
            score: 0,
          })
        }
      />
    </Suspense>
  );
}
function Cards() {
  const { campaign, session, expanded, setExpanded, played, quickRecord, coachPrompt, targetHit } =
    useDeskContext();
  return (
    <SessionPaths
      key={campaign.id + session.id}
      campaign={campaign}
      session={session}
      expanded={expanded}
      onExpand={setExpanded}
      onPlayed={(p, sid) => played(p as Branch, sid)}
      onQuick={(p, sid) => quickRecord(p as Branch, sid)}
      onAdapt={coachPrompt}
      targetId={targetHit?.kind === 'Play' ? targetHit.id : undefined}
      still
    />
  );
}
// Create an idea is for the scene in hand unless the DM picks another.
function Help({ scene }: { scene: string }) {
  const { campaign, coachPrompt } = useDeskContext(),
    [picked, setPicked] = useState<{ on: string; scene: string } | null>(null);
  return (
    <div className="help-room">
      <TableCoach campaign={campaign} onPrompt={coachPrompt} />
      <IdeaPanel
        scene={picked?.on === scene ? picked.scene : scene}
        onScene={(to) => setPicked({ on: scene, scene: to })}
      />
    </div>
  );
}
export function Room({
  room,
  scene,
  onClose,
}: {
  room: string;
  scene: string;
  onClose: () => void;
}) {
  return (
    <article className="card-page stage-room">
      <h2 tabIndex={-1}>{rooms[room]}</h2>
      {room === 'Combat' && <Fights onClose={onClose} />}
      {room === 'Paths' && <Cards />}
      {room === 'Table log' && <SessionLog />}
      {room === 'Quick help' && <Help scene={scene} />}
    </article>
  );
}
// The session's notes as they were written, opened at the scene in hand.
export function WholePlan({ scene }: { scene: string }) {
  const { session, memory, planPlays, bookPlays, setPlanTitle, setDraft, setModal } =
      useDeskContext(),
    guide = usePlanGuide(session, memory.playbook),
    { book } = planParts(session.plan),
    parts = guideSections(session.plan),
    heading = scene && parts.find((t) => t === scene || t.startsWith(scene + ' ('));
  useEffect(() => {
    if (heading) jumpToHeading(heading, 'instant');
  }, [heading]);
  return (
    <article className="card-page">
      <div className="notes-tools">
        <h2 tabIndex={-1}>Full notes</h2>
        {parts.length > 1 && (
          <select
            aria-label="Jump to a part of the notes"
            value=""
            onChange={(e) => jumpToHeading(e.target.value)}
          >
            <option value="">Jump to…</option>
            {parts.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="stage-plain"
          onClick={() => {
            setPlanTitle(session.title);
            setDraft(session.plan);
            setModal('plan');
          }}
        >
          Edit
        </button>
      </div>
      {book && (
        <details className="plan-book">
          <summary>
            The book’s short plan
            <small>The same opening scenes in brief. The guide below runs them in full.</small>
          </summary>
          <BookText text={book} plays={bookPlays} linkEvery />
        </details>
      )}
      <div className="plan-guide">
        <BookText text={guide} plays={planPlays} linkEvery />
      </div>
    </article>
  );
}
export function NearbyPage({ plays }: { plays: PlayLinks }) {
  const { deskCard } = useDeskContext();
  return (
    <article className="card-page">
      <h2 tabIndex={-1}>Table card, pins and rules</h2>
      {deskCard && <BookText text={deskCard} plays={plays} />}
      <PinnedIdea />
      <Nearby />
    </article>
  );
}
