import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { uid } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { sketchPages, sketchSlots, type SketchRow, type SketchSlot } from '../lib/world-sketch';

// A short form that starts a new campaign's wiki: a name and a line for the home base, a patron, the first quest, a villain
// and a faction. Blank rows are skipped; the DM can edit every page afterwards.
export default function WorldSketch({
  campaign,
  update,
  onDone,
  onCancel,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
  onDone: (added: number) => void;
  onCancel?: () => void;
}) {
  const [rows, setRows] = useState<Record<SketchSlot, SketchRow>>(
    () =>
      Object.fromEntries(
        sketchSlots.map((s) => [s.id, { name: '', line: '', known: s.known }]),
      ) as Record<SketchSlot, SketchRow>,
  );
  const set = (id: SketchSlot, change: Partial<SketchRow>) =>
    setRows((r) => ({ ...r, [id]: { ...r[id], ...change } }));
  const filled = sketchSlots.filter((s) => rows[s.id].name.trim()).length;
  function save() {
    const pages = sketchPages(campaign, rows, new Date().toISOString(), uid);
    if (pages.length)
      update((c) => {
        const m = memoryOf(c);
        return { ...c, memory: { ...m, pages: [...pages, ...m.pages] } };
      });
    onDone(pages.length);
  }
  return (
    <div className="world-sketch">
      <p className="tiny muted">
        A name and a line each is enough. Leave a row blank to skip it; you can edit every page
        later.
      </p>
      {sketchSlots.map((s) => (
        <fieldset key={s.id} className="world-sketch-row">
          <legend>{s.label}</legend>
          <input
            aria-label={s.label + ' name'}
            placeholder="Name"
            maxLength={120}
            value={rows[s.id].name}
            onChange={(e) => set(s.id, { name: e.target.value })}
          />
          <input
            aria-label={s.label + ' in one line'}
            placeholder={s.hint}
            maxLength={400}
            value={rows[s.id].line}
            onChange={(e) => set(s.id, { line: e.target.value })}
          />
          <label className="check-label">
            <input
              type="checkbox"
              checked={rows[s.id].known}
              onChange={(e) => set(s.id, { known: e.target.checked })}
            />
            <span>Players know</span>
          </label>
        </fieldset>
      ))}
      <div className="modal-actions">
        {onCancel && (
          <button className="button" onClick={onCancel}>
            <X size={14} />
            Cancel
          </button>
        )}
        <button className="button primary" disabled={!filled} onClick={save}>
          <Sparkles size={14} />
          {filled
            ? `Add ${filled} ${filled === 1 ? 'page' : 'pages'} to the wiki`
            : 'Add to the wiki'}
        </button>
      </div>
    </div>
  );
}
