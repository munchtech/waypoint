import { useState } from 'react';
import { BookOpen, Compass, Plus, Users } from 'lucide-react';

const KEY = 'waypoint-welcome-seen';
function seen() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

// First run: the DM lands in the example campaign, so say what it is, what the three main areas do, and how to start
// their own. Shown until dismissed or until they have a campaign of their own.
export default function Welcome({ onStart }: { onStart: () => void }) {
  const [hidden, setHidden] = useState(seen);
  if (hidden) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, '1');
    } catch {}
  };
  return (
    <section className="paper welcome" aria-labelledby="welcome-title">
      <div className="welcome-text">
        <span className="eyebrow">WELCOME TO WAYPOINT</span>
        <h2 id="welcome-title">This is an example campaign. Look around, then start your own.</h2>
        <ul className="welcome-areas">
          <li>
            <BookOpen size={16} aria-hidden />
            <span>
              <strong>Session</strong> runs the table: tonight’s guide, the paths the party might
              take, and the fights.
            </span>
          </li>
          <li>
            <Compass size={16} aria-hidden />
            <span>
              <strong>Campaign</strong> keeps the world straight: a wiki that links itself, maps,
              and who knows whom.
            </span>
          </li>
          <li>
            <Users size={16} aria-hidden />
            <span>
              <strong>Players</strong> shares what the party has learned: a player site and handouts
              for a second screen.
            </span>
          </li>
        </ul>
      </div>
      <div className="welcome-actions">
        <button className="button primary" onClick={onStart}>
          <Plus size={15} />
          Start my own campaign
        </button>
        <button className="button" onClick={dismiss}>
          Keep exploring
        </button>
      </div>
    </section>
  );
}
