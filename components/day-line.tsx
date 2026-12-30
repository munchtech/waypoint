import { CalendarDays } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { curly } from '../lib/curly';
import { daysOf, isDue, stillDue, timeName, whenDue } from '../lib/game-days';
import { memoryOf } from '../lib/memory';

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// What day it is in the campaign and what is coming, where a night is prepared and where it opens. Nothing until the DM
// or a scene has set the day.
export default function DayLine({ campaign }: { campaign: Campaign }) {
  if (!memoryOf(campaign).days) return null;
  const now = daysOf(campaign),
    due = stillDue(campaign);
  return (
    <div className="day-line">
      <p>
        <CalendarDays size={16} aria-hidden="true" />
        <strong>It’s {timeName(now)}</strong>
        {!due.length && ' in the campaign.'}
      </p>
      {due.length > 0 && (
        <ul>
          {due.slice(0, 4).map((d) => (
            <li key={d.id} className={isDue(d, now) ? 'now' : ''}>
              <b>{isDue(d, now) ? 'Due ' + whenDue(d, now) : capital(whenDue(d, now))}:</b>{' '}
              {curly(d.text)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
