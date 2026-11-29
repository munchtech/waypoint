import { useState } from 'react';
import { ArrowRight, Check, FileText, FileUp, MessageCircleQuestion } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { setupSteps, type SetupStep } from '../lib/setup-steps';
import WorldSketch from './world-sketch';
import DocImport from './doc-import';

const key = (id: string) => 'waypoint-setup-hidden:' + id;
function hiddenFor(id: string) {
  try {
    return localStorage.getItem(key(id)) === '1';
  } catch {
    return false;
  }
}
// Getting a new campaign ready, on the Session desk until every step is done or the DM hides it. The example campaign
// never shows it.
export default function SetupChecklist({
  campaign,
  update,
  onGo,
  onPlan,
  onAsk,
  onImport,
  notify,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
  onGo: (step: Exclude<SetupStep, 'world' | 'plan'>) => void;
  onPlan: () => void;
  onAsk: () => void;
  onImport: () => void;
  notify: (text: string) => void;
}) {
  const [hidden, setHidden] = useState(() => hiddenFor(campaign.id)),
    [hiddenFor_, setHiddenFor] = useState(campaign.id),
    [sketching, setSketching] = useState(false),
    [importing, setImporting] = useState(false);
  if (hiddenFor_ !== campaign.id) {
    setHiddenFor(campaign.id);
    setHidden(hiddenFor(campaign.id));
    setSketching(false);
    setImporting(false);
  }
  const steps = setupSteps(campaign),
    done = steps.filter((s) => s.done).length;
  if (hidden || campaign.id === 'demo' || done === steps.length) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(key(campaign.id), '1');
    } catch {}
  };
  const go = (id: SetupStep) => {
    if (id === 'world') setSketching(true);
    else if (id === 'plan') onPlan();
    else onGo(id);
  };
  return (
    <section className="paper setup-checklist" aria-labelledby="setup-title">
      <div className="setup-head">
        <div>
          <span className="eyebrow">GETTING {campaign.name.toUpperCase()} READY</span>
          <h2 id="setup-title">
            {done ? `${done} of ${steps.length} done` : 'Five steps before the first game'}
          </h2>
        </div>
        <button className="text-button" onClick={hide}>
          Hide this
        </button>
      </div>
      <ol className="setup-steps">
        {steps.map((s) => (
          <li key={s.id} className={s.done ? 'done' : ''}>
            <span className="setup-tick" aria-hidden>
              {s.done && <Check size={12} />}
            </span>
            <div>
              <strong>{s.title}</strong>
              <p>{s.detail}</p>
            </div>
            {s.done ? (
              <span className="tiny muted">Done</span>
            ) : s.id === 'world' && sketching ? (
              <span />
            ) : (
              <button className="text-button" aria-label={s.title} onClick={() => go(s.id)}>
                {s.id === 'world' ? 'Start' : 'Open'}
                <ArrowRight size={13} />
              </button>
            )}
            {s.id === 'world' && sketching && !s.done && (
              <WorldSketch
                campaign={campaign}
                update={update}
                onCancel={() => setSketching(false)}
                onDone={(n) => {
                  setSketching(false);
                  notify(
                    n
                      ? `${n} ${n === 1 ? 'page' : 'pages'} added to the World wiki, linked to each other.`
                      : 'Those names are already in the wiki.',
                  );
                }}
              />
            )}
          </li>
        ))}
      </ol>
      <div className="setup-import">
        <p>
          <strong>Already have notes?</strong> Turn a document into wiki pages, one for each
          heading, or let Claude read your notes and propose pages. Nothing is added until you
          choose it.
        </p>
        {importing ? (
          <DocImport
            campaign={campaign}
            update={update}
            onCancel={() => setImporting(false)}
            onDone={(n) => {
              setImporting(false);
              notify(
                n
                  ? `${n} ${n === 1 ? 'page' : 'pages'} added to the World wiki from your document.`
                  : 'Those pages are already in the wiki.',
              );
            }}
          />
        ) : (
          <>
            <div className="setup-import-actions">
              <button className="button" onClick={() => setImporting(true)}>
                <FileText size={14} />
                Turn a document into pages
              </button>
              <button className="button" onClick={onImport}>
                <FileUp size={14} />
                Import a notes file
              </button>
              <button className="button" onClick={onAsk}>
                <MessageCircleQuestion size={14} />
                Attach a document in Ask
              </button>
            </div>
            <p className="tiny muted">
              Turning a document into pages works on its headings and doesn’t use Claude. A notes
              file (.txt or .md) goes into the Session journal; press Find what’s new to read it. In
              Ask, choose Make changes to attach a PDF, a document or a photo of your notes.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
