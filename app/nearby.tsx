import { ArrowUpRight, ChevronRight, X } from 'lucide-react';
import InlineMarks from '../components/inline-marks';
import MaterialBody from '../components/material-body';
import SessionRules from '../components/session-rules';
import { pageName } from '../lib/page-name';
import { trackerStatus } from '../lib/trackers';
import { useDeskContext } from './use-desk';

// What the DM keeps to hand while a session runs, on the desk and on the Play screen.
// The saved idea pinned to this session.
export function PinnedIdea() {
  const { pinnedCard, updateSession, setCardResult, setModal } = useDeskContext();
  if (!pinnedCard) return null;
  return (
    <details className="desk-reference">
      <summary>Pinned reference · {pinnedCard.title}</summary>
      <div className="section-title">
        <div>
          <span className="eyebrow">PINNED IDEA</span>
          <h3>{pinnedCard.title}</h3>
        </div>
        <button
          className="text-button unpin-material"
          onClick={() => updateSession((s) => ({ ...s, pinnedCardId: undefined }))}
        >
          <X size={14} />
          Unpin
        </button>
      </div>
      {pinnedCard.readAloud && (
        <div className="read-aloud">
          <span className="eyebrow">SAY IT AT THE TABLE</span>
          <blockquote>
            <InlineMarks text={pinnedCard.readAloud} />
          </blockquote>
        </div>
      )}
      <details>
        <summary>Response & possible consequences</summary>
        <MaterialBody body={pinnedCard.body} />
        {pinnedCard.consequence && <p className="prose">{pinnedCard.consequence}</p>}
      </details>
      <button
        className="text-button"
        onClick={() => {
          setCardResult(pinnedCard);
          setModal('card');
        }}
      >
        Open full card <ArrowUpRight size={13} />
      </button>
    </details>
  );
}
// The latest saved ideas, the pinned wiki pages and the rules kept for this session.
export function Nearby() {
  const {
      campaign,
      session,
      memory,
      updateSession,
      setView,
      setCardResult,
      setModal,
      showReference,
    } = useDeskContext(),
    pinnedPages = memory.pages.filter((page) => memory.pins?.includes(page.id)).slice(0, 5);
  return (
    <>
      {(campaign.cards.length > 0 || pinnedPages.length > 0) && (
        <section className="recent-material">
          <div className="section-title">
            <h3>Pinned and nearby</h3>
            {campaign.cards.length > 0 && (
              <button className="text-button" onClick={() => setView('Saved material')}>
                View all <ArrowUpRight size={13} />
              </button>
            )}
          </div>
          {campaign.cards.slice(0, 3).map((card) => {
            const live = trackerStatus(campaign, card);
            return (
              <button
                className="recent-material-item"
                key={card.id}
                onClick={() => {
                  setCardResult(card);
                  setModal('card');
                }}
              >
                <span>
                  <small>{live ? 'Live tracker' : card.kind}</small>
                  <strong>
                    {card.title}
                    {live && ' · ' + live}
                  </strong>
                </span>
                <ChevronRight size={16} />
              </button>
            );
          })}
          {pinnedPages.length > 0 && (
            <div className="handy-references">
              {pinnedPages.map((page) => (
                <button
                  className="recent-material-item"
                  key={page.id}
                  onClick={() => showReference(page.id)}
                >
                  <span>
                    <small>Pinned · {page.kind}</small>
                    <strong>{pageName(page)}</strong>
                  </span>
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <SessionRules
        references={session.ruleReferences || []}
        onRemove={(id) =>
          updateSession((s) => ({
            ...s,
            ruleReferences: (s.ruleReferences || []).filter((r) => r.id !== id),
          }))
        }
        onBrowse={() => setView('Rules library')}
      />
    </>
  );
}
