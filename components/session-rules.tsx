import RuleBody from './rule-body';
import { BookOpen, Pin, X } from 'lucide-react';
import type { RuleReference } from '../lib/rules';
export default function SessionRules({
  references,
  onRemove,
  onBrowse,
}: {
  references: RuleReference[];
  onRemove: (id: string) => void;
  onBrowse: () => void;
}) {
  return (
    <section className="session-rules">
      <div className="section-title">
        <h3>
          <BookOpen size={16} /> Session references
          {references.length > 0 && <span>{references.length}/6</span>}
        </h3>
        <button className="text-button" onClick={onBrowse}>
          Browse rules
        </button>
      </div>
      {references.length ? (
        <>
          <p>These snapshots are included when you ask AI to prepare or improvise.</p>
          {references.map((r) => (
            <div className="session-rule" key={r.id}>
              <details>
                <summary>
                  <Pin size={13} />
                  {r.name}
                  <small>
                    {r.edition} · {r.source}
                  </small>
                </summary>
                <p className="rule-source">
                  {r.kind} · {r.source}
                  {r.page ? ' · page ' + r.page : ''}
                </p>
                <RuleBody body={r.body} />
              </details>
              <button
                className="icon-button"
                aria-label={'Unpin ' + r.name}
                onClick={() => onRemove(r.id)}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </>
      ) : (
        <p>
          Keep a creature, spell or ruling nearby. Browse the offline rules library to pin up to six
          references.
        </p>
      )}
    </section>
  );
}
