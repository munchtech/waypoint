import { useEffect, useState } from 'react';
import { CheckCircle2, Clock3 } from 'lucide-react';
import { sessionLabel, type Campaign, type Session } from '../lib/campaign';
import { goingOn, leftOpen } from '../lib/left-open';

// Offered when a game night was never wrapped up (lib/left-open): close it where it stopped, or carry on with it.
export default function LeftOpen({
  campaign,
  session,
  onWrapUp,
  onGoOn,
}: {
  campaign: Campaign;
  session: Session;
  onWrapUp: () => void;
  // `at` is when the night stopped, which is where its clock stops too.
  onGoOn: (at: number) => void;
}) {
  const [now, setNow] = useState(() => Date.now()),
    [answered, setAnswered] = useState(0);
  // The app may have been open all night: looked at again now and then, and when the DM comes back to it.
  useEffect(() => {
    const look = () => setNow(Date.now()),
      timer = setInterval(look, 60000);
    window.addEventListener('focus', look);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', look);
    };
  }, []);
  const left = leftOpen(campaign, session, now);
  if (!left || left.at === answered) return null;
  const when = new Date(left.at),
    name = sessionLabel(session.title, campaign.sessions.indexOf(session) + 1).split(/[:·]/)[0];
  return (
    <section className="left-open" aria-label="A session left open">
      <Clock3 size={18} aria-hidden="true" />
      <p>
        <strong>
          {name.trim()} is still open from{' '}
          {when.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}.
        </strong>{' '}
        The last thing that happened was at{' '}
        {when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, so its clock stops
        there.
      </p>
      <button type="button" className="button primary small" onClick={onWrapUp}>
        <CheckCircle2 size={14} />
        Wrap it up
      </button>
      <button
        type="button"
        className="button small"
        onClick={() => {
          goingOn(session.id, left.at);
          setAnswered(left.at);
          onGoOn(left.at);
        }}
      >
        We’ll carry on with it
      </button>
    </section>
  );
}
