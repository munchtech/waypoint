import { ArrowRight, Plus, ScrollText } from 'lucide-react';
import { FoundryTableLog } from '../components/foundry-live';
import { useDeskContext } from './use-desk';

// What has been recorded this session, each line open to change, and what Foundry's chat says happened.
export default function SessionLog() {
  const { campaign, session, record, openOutcome, setView, wrapUp } = useDeskContext();
  return (
    <>
      <section className="paper">
        <div className="section-title">
          <h3>What’s happened this session</h3>
          <button className="text-button" onClick={() => record()}>
            <Plus size={15} /> Record what happened
          </button>
        </div>
        {campaign.events.filter((e) => e.sessionId === session.id).length ? (
          campaign.events
            .filter((e) => e.sessionId === session.id)
            .map((e) => (
              <div className="timeline-item" key={e.id}>
                <span className="timeline-dot" />
                <strong>
                  {e.style} · {e.enjoyment}
                </strong>
                <p>{e.text}</p>
                <button className="text-button" onClick={() => openOutcome(e)}>
                  Edit details
                </button>
              </div>
            ))
        ) : (
          <div className="empty">
            <ScrollText />
            <h3>Nothing recorded yet</h3>
            <p>Record a choice from a path card, or add something unexpected.</p>
          </div>
        )}
        <div className="flow-actions">
          <button className="button" onClick={() => setView('Discoveries')}>
            Review discoveries <ArrowRight size={15} />
          </button>
          <button className="button primary" onClick={wrapUp}>
            {session.done ? 'Review the wrap-up' : 'Wrap up session'} <ArrowRight size={15} />
          </button>
        </div>
      </section>
      <FoundryTableLog campaign={campaign} session={session} />
    </>
  );
}
