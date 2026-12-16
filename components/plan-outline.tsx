'use client';
import { useMemo, useState } from 'react';
import { ListTree } from 'lucide-react';
import { guideSections } from '../lib/session-notes';
import { useReadingSection } from './use-reading-section';

// The session guide's sections beside the notes: always in view, the one you're reading marked, one click to each.
const openKey = 'waypoint-outline-open';
const wasOpen = () => {
  try {
    return localStorage.getItem(openKey) !== 'no';
  } catch {
    return true;
  }
};
// "Read-alouds (Session 1)" → "Read-alouds", and (Session 16B) too: the session is already on screen. A day or place after it stays.
const shortTitle = (title: string) =>
  title.replace(/\s*\(Session \d+[A-Z]?(?:, ([^)]+))?\)/, (_, rest?: string) =>
    rest ? ` (${rest})` : '',
  );
export default function PlanOutline({
  plan,
  jumped,
  onJump,
}: {
  plan: string;
  // The section last jumped to.
  jumped: string;
  onJump: (title: string) => void;
}) {
  const sections = useMemo(() => guideSections(plan), [plan]),
    reading = useReadingSection(sections, jumped),
    [open, setOpen] = useState(wasOpen);
  if (sections.length < 2) return null;
  return (
    <details
      className="paper plan-outline"
      open={open}
      onToggle={(e) => {
        const next = e.currentTarget.open;
        setOpen(next);
        try {
          localStorage.setItem(openKey, next ? 'yes' : 'no');
        } catch {}
      }}
    >
      <summary>
        <ListTree size={16} aria-hidden="true" />
        In these notes
      </summary>
      <nav aria-label="In these notes">
        {sections.map((s) => {
          const name = shortTitle(s),
            scene = name.match(/^(Scene \d+)[:.]?\s+(.+)$/);
          return (
            <button
              key={s}
              type="button"
              className={scene ? 'outline-scene' : undefined}
              aria-current={s === reading ? 'location' : undefined}
              onClick={() => onJump(s)}
            >
              {scene ? (
                <>
                  <small>{scene[1]}</small> {scene[2]}
                </>
              ) : (
                name
              )}
            </button>
          );
        })}
      </nav>
    </details>
  );
}
