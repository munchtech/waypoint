'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CornerDownRight, Search, X } from 'lucide-react';
import PlayCard from './play-card';
import type { Campaign, Session } from '../lib/campaign';
import type { SearchHit } from '../lib/campaign-search';
import { echoes, sessionTag, type Play, type Playbook } from '../lib/playbook';
import { tableSearch } from '../lib/table-search';

// Live mode's "what did they just do?": the cards, pages and people that answer it, tonight's first (lib/table-search).
// "/" focuses it from anywhere, Enter opens the best match, Escape clears. Empty, it lists the earlier choices that land tonight.
export default function LiveLookup({
  campaign,
  session,
  pb,
  scene,
  onPlayed,
  onQuick,
  onOpen,
  onIdea,
}: {
  campaign: Campaign;
  session: Session;
  pb: Playbook;
  // The scene the table is in: its cards come first.
  scene?: string;
  // Opens anything that isn't a card: a page, a person, a stat block.
  onOpen: (hit: SearchHit) => void;
  onPlayed: (play: Play, sessionId?: string) => void;
  onQuick?: (play: Play, sessionId?: string) => void;
  // Starts a response in Create an idea from what the players did, when no play covers it.
  onIdea?: (what: string) => void;
}) {
  const [query, setQuery] = useState(''),
    [open, setOpen] = useState(''),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) &&
        !document.querySelector('.modal')
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const results = tableSearch(campaign, session, query, scene, 6);
  const recorded = new Set(campaign.events.map((e) => e.branchId)),
    coming = query.trim() ? [] : echoes(campaign, pb).filter((e) => e.sessionId === session.id);
  return (
    <section className="live-lookup" aria-labelledby="live-lookup-title">
      <h3 id="live-lookup-title" className="sr-only">
        What did they just do?
      </h3>
      <div className="search-row">
        <Search size={18} />
        <input
          ref={input}
          aria-label="What did they just do?"
          aria-keyshortcuts="/"
          placeholder="What did they just do? “bribe Quill”, “dive”, “Speak with Dead”… (press /)"
          value={query}
          maxLength={200}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) {
              e.preventDefault();
              if (results[0].play) setOpen(results[0].id);
              else onOpen(results[0]);
            }
            if (e.key === 'Escape' && query) {
              e.preventDefault();
              setQuery('');
              setOpen('');
            }
          }}
        />
        {query && (
          <button className="icon-button" aria-label="Clear lookup" onClick={() => setQuery('')}>
            <X size={15} />
          </button>
        )}
      </div>
      {query.trim().length > 1 &&
        (results.length ? (
          <div className="live-results" role="status" aria-live="polite">
            {results.map((hit) =>
              hit.play ? (
                <PlayCard
                  key={hit.id}
                  play={hit.play}
                  pb={pb}
                  label={hit.label}
                  open={open === hit.id}
                  recorded={recorded.has(hit.id)}
                  onToggle={() => setOpen(open === hit.id ? '' : hit.id)}
                  onPlayed={(play) => onPlayed(play, hit.sessionId || session.id)}
                  onQuick={onQuick && ((play) => onQuick(play, hit.sessionId || session.id))}
                />
              ) : (
                <button
                  key={hit.kind + hit.id}
                  type="button"
                  className="live-hit"
                  onClick={() => onOpen(hit)}
                >
                  <span>
                    <small>{hit.label}</small>
                    <strong>{hit.title}</strong>
                    {hit.line && <span>{hit.line}</span>}
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ),
            )}
          </div>
        ) : null)}
      {query.trim().length > 1 && !results.some((hit) => hit.play) && (
        <p className="tiny muted" role="status">
          No prepared play matches. Use the four responses: can it happen, what does it cost, how
          does the world react, what door does it open?{' '}
          {onIdea && (
            <button className="text-button" onClick={() => onIdea(query.trim())}>
              Make a response for this
            </button>
          )}
        </p>
      )}
      {coming.length > 0 && (
        <div className="coming-back compact">
          <h4>
            <CornerDownRight size={14} />
            Coming back tonight
          </h4>
          <ul>
            {coming.map((e) => (
              <li key={e.play.id + e.text}>
                <span>{e.text}</span>
                <small>
                  {sessionTag(campaign, e.from)} · {e.play.title}
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
