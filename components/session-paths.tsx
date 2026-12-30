'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Campaign, Session } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { isPossible, rankPlays, searchPlays, type Play } from '../lib/playbook';
import PlayCard from './play-card';
import { jumped } from '../lib/scroll-place';
import { byPlan as planOrder, useNowScene } from '../lib/scene-now';
import { FoundrySceneMap } from './foundry-live';
import { keepScene, keptFor, setKept, type KeptGroup } from '../lib/kept-plays';
import { count } from '../lib/plural';

type Props = {
  campaign: Campaign;
  session: Session;
  expanded: string | null;
  onExpand: (id: string | null) => void;
  onPlayed: (play: Play, sessionId?: string) => void;
  onQuick: (play: Play, sessionId?: string) => void;
  onAdapt: (prompt: string) => void;
  // Changes the campaign; with it, the Now bar offers Foundry following the scene.
  update?: (fn: (c: Campaign) => Campaign) => void;
  targetId?: string;
  // In Live mode the live lookup above is the one search box, so this list drops its own.
  hideSearch?: boolean;
  // Leaves out the Now bar, where another button moves the table from scene to scene.
  still?: boolean;
};
// A collapsible group that renders its cards only while open, so hundreds of plays cost nothing until asked for.
function Group({
  title,
  size,
  open: startOpen,
  children,
}: {
  title: string;
  size: number;
  open: boolean;
  children: () => ReactNode;
}) {
  // Follows the parent's choice when it changes (a new current scene), and the reader's clicks in between.
  const [open, setOpen] = useState(startOpen),
    [given, setGiven] = useState(startOpen);
  if (given !== startOpen) {
    setGiven(startOpen);
    setOpen(startOpen);
  }
  return (
    <details
      className="scene-group"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <span>{title}</span>
        <small>{size === 1 ? '1 path' : size + ' paths'}</small>
      </summary>
      {open && children()}
    </details>
  );
}
export default function SessionPaths({
  campaign,
  session,
  expanded,
  onExpand,
  onPlayed,
  onQuick,
  onAdapt,
  targetId,
  hideSearch = false,
  still = false,
  update,
}: Props) {
  const pb = memoryOf(campaign).playbook;
  const [query, setQuery] = useState(''),
    [scope, setScope] = useState(() =>
      targetId && (pb?.anytime || []).some((p) => p.id === targetId) ? 'Anytime' : 'This session',
    ),
    [showBlocked, setShowBlocked] = useState(true),
    [current, chooseScene] = useNowScene(session.id);
  const list = useRef<HTMLDivElement>(null);
  const scoped =
    scope === 'Anytime'
      ? pb?.anytime || []
      : scope === 'All sessions'
        ? [...campaign.sessions.flatMap((s) => s.branches), ...(pb?.anytime || [])]
        : session.branches;
  const ordered = query.trim()
    ? searchPlays(query, scoped)
    : pb
      ? rankPlays(campaign, pb, scoped).map((r) => r.play)
      : scoped;
  const plays = ordered.filter((p) => showBlocked || !pb || isPossible(pb, p));
  // Scenes in the order the session plan runs them; plays without a scene come last.
  const byPlan = planOrder(session.plan);
  const sessionScenes = [...new Set(session.branches.map((p) => p.scene || ''))]
    .filter(Boolean)
    .sort(byPlan);
  // "Now" narrows this session's paths to the scene the table is in; the other scenes stay one click away.
  const nowScene =
    scope === 'This session' && !query.trim() && sessionScenes.includes(current) ? current : '';
  const scenes = [...new Set(plays.map((p) => p.scene || ''))].sort((a, b) =>
    nowScene ? Number(b === nowScene) - Number(a === nowScene) || byPlan(a, b) : byPlan(a, b),
  );
  const step = (by: number) => {
    const i = sessionScenes.indexOf(nowScene);
    chooseScene(sessionScenes[Math.min(sessionScenes.length - 1, Math.max(0, i + by))]);
  };
  // Which session each play belongs to, for labels, recording and the grouped "All sessions" list.
  const owner = new Map(
    campaign.sessions.flatMap((x) => x.branches.map((p) => [p.id, x.id] as const)),
  );
  const wide = scope === 'All sessions' && !query.trim();
  // Prep kept at an earlier wrap-up, waiting at the top until it is played (here, so it records to tonight) or dropped.
  const kept = scope === 'This session' && !query.trim() ? keptFor(campaign, session) : [];
  const keptCard = (play: Play, g: KeptGroup) => (
    <div key={play.id} data-play-id={play.id}>
      <PlayCard
        play={play}
        pb={pb}
        label={g.from.title}
        open={expanded === play.id}
        recorded={false}
        onToggle={() => onExpand(expanded === play.id ? null : play.id)}
        onPlayed={(p) => onPlayed(p, session.id)}
        onQuick={(p) => onQuick(p, session.id)}
        onAdapt={() =>
          onAdapt(
            `Help me bring back this card from ${g.from.title}: ${play.title}.
Prepared response: ${play.response}
Where the party is now: `,
          )
        }
      />
      {update && (
        <button
          className="text-button kept-drop"
          onClick={() => update((c) => setKept(c, g.from.id, [play.id], false))}
        >
          Not needed any more
        </button>
      )}
    </div>
  );
  const card = (play: Play) => {
    const at = campaign.sessions.find((x) => x.id === owner.get(play.id));
    return (
      <div key={play.id} data-play-id={play.id}>
        <PlayCard
          play={play}
          pb={pb}
          label={scope === 'This session' || wide ? undefined : at?.title || 'Anytime'}
          open={expanded === play.id}
          recorded={campaign.events.some((e) => e.branchId === play.id)}
          onToggle={() => onExpand(expanded === play.id ? null : play.id)}
          onPlayed={(p) => onPlayed(p, at?.id)}
          onQuick={(p) => onQuick(p, at?.id)}
          onAdapt={() =>
            onAdapt(
              `Help me respond to this possible choice: ${play.title}.
Prepared response: ${play.response}
Players actually said or did: 
Treat this as hypothetical until I record an outcome.`,
            )
          }
        />
      </div>
    );
  };
  useEffect(() => {
    if (!targetId) return;
    const card = [...(list.current?.querySelectorAll<HTMLElement>('[data-play-id]') || [])].find(
      (el) => el.dataset.playId === targetId,
    );
    requestAnimationFrame(() => {
      // Claims the scroll, so the change of screen that brought the DM here doesn't put the page back at the top.
      if (card) jumped();
      card?.scrollIntoView({ block: 'center' });
      card?.querySelector<HTMLButtonElement>('.branch-head')?.focus({ preventScroll: true });
    });
  }, [targetId]);
  return (
    <div className="session-paths" ref={list}>
      <div className="path-search">
        {!hideSearch && (
          <label>
            <Search size={16} />
            <input
              aria-label="Search prepared paths"
              placeholder="A choice, character, spell, or response…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={200}
            />
          </label>
        )}
        <select aria-label="Which plays" value={scope} onChange={(e) => setScope(e.target.value)}>
          {['This session', ...(pb ? ['Anytime'] : []), 'All sessions'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {pb && (
          <label className="check-label">
            <input
              type="checkbox"
              checked={showBlocked}
              onChange={(e) => setShowBlocked(e.target.checked)}
            />
            Include blocked paths
          </label>
        )}
      </div>
      {!still && scope === 'This session' && sessionScenes.length > 1 && (
        <div className="scene-now" role="group" aria-label="Scene the table is in">
          <span className="eyebrow">NOW</span>
          <button
            className="icon-button"
            aria-label="Previous scene"
            disabled={!nowScene || sessionScenes.indexOf(nowScene) === 0}
            onClick={() => step(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <select
            aria-label="Current scene"
            value={nowScene}
            disabled={!!query.trim()}
            onChange={(e) => chooseScene(e.target.value)}
          >
            <option value="">Every scene</option>
            {sessionScenes.map((sc) => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            aria-label="Next scene"
            disabled={nowScene === sessionScenes[sessionScenes.length - 1]}
            onClick={() => (nowScene ? step(1) : chooseScene(sessionScenes[0]))}
          >
            <ChevronRight size={16} />
          </button>
          {update && (
            <FoundrySceneMap
              campaign={campaign}
              session={session}
              scene={nowScene}
              update={update}
            />
          )}
        </div>
      )}
      <p className="tiny muted" role="status">
        {plays.length} prepared {plays.length === 1 ? 'path' : 'paths'}
        {nowScene
          ? ' · ' + plays.filter((p) => (p.scene || '') === nowScene).length + ' in this scene'
          : ''}
      </p>
      {kept.length > 0 && (
        <section className="kept-plays" aria-label="Kept from earlier sessions">
          <h4>
            Kept from earlier{' '}
            {kept.some((g) => g.plays.length) && (
              <small className="muted">
                ·{' '}
                {count(
                  kept.reduce((n, g) => n + g.plays.length, 0),
                  'card',
                )}
              </small>
            )}
          </h4>
          {kept.map((g) => (
            <Group
              key={g.from.id + ':' + g.scene}
              title={(g.scene || 'Cards with no scene') + ' · from ' + g.from.title}
              size={g.plays.length}
              open={true}
            >
              {() => (
                <>
                  {g.whole && update && (
                    <p className="kept-scene tiny muted">
                      {g.waits
                        ? 'Another scene has this name tonight, so this one waits for a later session.'
                        : 'On the Play screen with tonight’s scenes, marked “From last time”.'}
                      <button
                        className="text-button"
                        onClick={() =>
                          update((c) =>
                            keepScene(c, g.from.id, { scene: g.scene, plays: g.plays }, false),
                          )
                        }
                      >
                        Drop the whole scene
                      </button>
                    </p>
                  )}
                  {g.plays.map((p) => keptCard(p, g))}
                </>
              )}
            </Group>
          ))}
        </section>
      )}
      {!plays.length && (
        <div className="empty">
          <p>
            {query
              ? 'No prepared paths match. Try a name or a shorter phrase.'
              : 'Add session notes, then prepare paths.'}
          </p>
        </div>
      )}
      {wide
        ? // Every session's paths: one group per session, the current one open, the rest drawn when opened.
          [...campaign.sessions.map((x) => x.id), 'anytime']
            .map((id) => ({
              id,
              title:
                id === 'anytime'
                  ? 'Anytime'
                  : campaign.sessions.find((x) => x.id === id)?.title || 'Session',
              items: plays.filter((p) => (owner.get(p.id) || 'anytime') === id),
            }))
            .filter((g) => g.items.length)
            .map((g) => (
              <Group
                key={g.id}
                title={g.title}
                size={g.items.length}
                open={g.id === session.id || g.items.some((p) => p.id === targetId)}
              >
                {() => g.items.map(card)}
              </Group>
            ))
        : scenes.map((scene) => {
            const items = plays.filter((p) => (p.scene || '') === scene);
            if (!scene)
              return (
                <div className="branches" key="ungrouped">
                  {items.map(card)}
                </div>
              );
            return (
              <Group
                key={scene}
                title={scene}
                size={items.length}
                open={!nowScene || scene === nowScene || items.some((p) => p.id === targetId)}
              >
                {() => items.map(card)}
              </Group>
            );
          })}
    </div>
  );
}
