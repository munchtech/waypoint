'use client';
import { useState } from 'react';
import MentionTextarea from './mention-textarea';
import { Monitor, FileText, Plus, Check, Download } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { memoryOf, handoutSchema, type Handout } from '../lib/memory';
import { composePlayerHandout } from '../lib/campaign-search';
import { pageName } from '../lib/page-name';
import { appFetch, isDesktop } from '../lib/transport';
import { FoundryShowButton } from './foundry-live';
export default function PlayerHandouts({
  campaign,
  update,
  initialId,
}: {
  initialId?: string;
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const m = memoryOf(campaign),
    [draft, setDraft] = useState<Handout | null>(() => {
      const h = memoryOf(campaign).handouts?.find((h) => h.id === initialId);
      return h ? structuredClone(h) : null;
    }),
    [selected, setSelected] = useState<string[]>([]),
    [reviewed, setReviewed] = useState(false),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const eligible = m.pages.filter((p) => p.visibility === 'Party knows' && p.status !== 'Planned');
  function edit(value: Handout) {
    setDraft(value);
    setReviewed(false);
    setMessage('');
  }
  function blank() {
    edit({
      id: crypto.randomUUID(),
      title: 'Previously, on our adventure…',
      body: '',
      sourcePageIds: [],
      updated: new Date().toISOString(),
    });
  }
  function save() {
    if (!draft?.title.trim() || !draft.body.trim()) return;
    if (!handoutSchema.safeParse(draft).success) {
      setMessage(
        'This handout exceeds the allowed length. Shorten it to 30,000 characters before saving.',
      );
      return;
    }
    const h = { ...draft, updated: new Date().toISOString() };
    update((c) => {
      const mem = memoryOf(c),
        list = mem.handouts || [];
      return {
        ...c,
        memory: {
          ...mem,
          handouts: list.some((v) => v.id === h.id)
            ? list.map((v) => (v.id === h.id ? h : v))
            : [h, ...list],
        },
      };
    });
    setMessage('Draft saved. Review the exact text before presenting.');
  }
  async function display(clear = false) {
    if (!clear && (!draft || !reviewed)) return;
    setBusy(true);
    try {
      const r = await appFetch(clear ? '/api/player/clear' : '/api/player/show', {
        method: 'POST',
        body: JSON.stringify(clear ? {} : { title: draft!.title, body: draft!.body }),
      });
      const data = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(data.error || 'Could not open player display');
      setMessage(
        clear
          ? 'Player display cleared.'
          : 'Presented a snapshot of the reviewed text. Share only the Player display window in Discord.',
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  function exportText() {
    if (!draft || !reviewed) return;
    const a = document.createElement('a');
    const url = URL.createObjectURL(
      new Blob([draft.title + '\n\n' + draft.body], { type: 'text/plain' }),
    );
    a.href = url;
    a.download = 'waypoint-handout.txt';
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="content-grid handout-workspace">
      <section className="paper">
        <span className="eyebrow">WHAT THE PLAYERS SEE</span>
        <h2>Player handouts</h2>
        <p className="muted">
          Build a recap from party-known wiki pages, or write a handout. Review the exact text
          before showing it.
        </p>
        <button className="button" onClick={blank}>
          <Plus size={15} /> Write a handout
        </button>
        <h3>Party-known sources</h3>
        <p className="tiny muted">
          DM-only pages, private notes, source quotes and planned reveals are excluded. Rumors
          retain their status.
        </p>
        <div className="handout-sources">
          {eligible.map((p) => (
            <label className="check-label" key={p.id}>
              <input
                type="checkbox"
                checked={selected.includes(p.id)}
                onChange={(e) =>
                  setSelected((ids) =>
                    e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id),
                  )
                }
              />
              <span>
                {pageName(p)}
                <small>{p.status}</small>
              </span>
            </label>
          ))}
        </div>
        {!selected.some((id) => eligible.some((p) => p.id === id)) && (
          <p id="recap-hint" className="tiny muted">
            {eligible.length
              ? 'Choose at least one page above to assemble a recap.'
              : 'No pages are marked “Party knows” yet. Set a wiki page’s visibility to “Party knows” and it will be listed here.'}
          </p>
        )}
        <button
          className="button primary"
          aria-describedby={
            !selected.some((id) => eligible.some((p) => p.id === id)) ? 'recap-hint' : undefined
          }
          disabled={!selected.some((id) => eligible.some((p) => p.id === id))}
          onClick={() =>
            edit({
              id: crypto.randomUUID(),
              title: 'Previously, on our adventure…',
              body: composePlayerHandout(campaign, selected),
              sourcePageIds: eligible.filter((p) => selected.includes(p.id)).map((p) => p.id),
              updated: new Date().toISOString(),
            })
          }
        >
          <FileText size={15} /> Assemble recap draft
        </button>
        <h3>Saved drafts</h3>
        {(m.handouts || []).map((h) => (
          <button className="session-list-item" key={h.id} onClick={() => edit(structuredClone(h))}>
            <FileText size={17} />
            <div>
              <strong>{h.title}</strong>
              <small>{new Date(h.updated).toLocaleDateString()}</small>
            </div>
          </button>
        ))}
        {!(m.handouts || []).length && (
          <p className="muted">Your saved recaps and handouts will appear here.</p>
        )}
      </section>
      <section className="paper">
        {draft ? (
          <>
            <label>
              Title
              <input
                maxLength={200}
                value={draft.title}
                onChange={(e) => edit({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Exact text to share
              <MentionTextarea
                rows={16}
                maxLength={30000}
                value={draft.body}
                onChange={(e) => edit({ ...draft, body: e.target.value })}
              />
            </label>
            <p className="tiny muted">
              {draft.body.length.toLocaleString()} / 30,000 characters
              {draft.body.length > 30000
                ? ' · Shorten this assembled draft before saving or displaying.'
                : ''}
            </p>
            <button
              className="button"
              disabled={draft.body.length > 30000 || !draft.title.trim() || !draft.body.trim()}
              onClick={save}
            >
              <Check size={15} /> Save draft
            </button>
            <label className="check-label review-handout">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
              />{' '}
              I reviewed this text for my players.
            </label>
            <div className="recorder-actions">
              <button
                className="button primary"
                disabled={
                  draft.body.length > 30000 ||
                  !reviewed ||
                  busy ||
                  !draft.body.trim() ||
                  !isDesktop()
                }
                onClick={() => display()}
              >
                <Monitor size={15} /> Show player window
              </button>
              <button
                className="button"
                disabled={!reviewed || !draft.body.trim()}
                onClick={exportText}
              >
                <Download size={15} /> Export text
              </button>
              <FoundryShowButton
                campaign={campaign}
                handout={draft.id}
                disabled={
                  !reviewed
                    ? 'Review the text first.'
                    : !memoryOf(campaign).handouts?.some(
                          (h) =>
                            h.id === draft.id && h.title === draft.title && h.body === draft.body,
                        )
                      ? 'Save the draft first; Foundry gets the saved handout.'
                      : ''
                }
              />
            </div>
            <p className="tiny muted">
              Editing this draft resets review. Changes do not alter an already-open player display
              until you show it again.
            </p>
          </>
        ) : (
          <div className="empty">
            <Monitor size={34} />
            <h3>Show handouts on a second screen</h3>
            <p>
              Only the handout title and text are sent to this window. It has no campaign navigation
              or DM data.
            </p>
          </div>
        )}
        {isDesktop() && (
          <div className="handout-clear">
            <button className="text-button" disabled={busy} onClick={() => display(true)}>
              Clear player display
            </button>
          </div>
        )}
        {message && (
          <p role="status" className="info-box">
            {message}
          </p>
        )}
      </section>
    </div>
  );
}
