'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Pin, X } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { bestiaryOf } from '../lib/homebrew';
import { pageName } from '../lib/page-name';
import { searchCampaign, type SearchHit } from '../lib/campaign-search';
import BookText from './book-text';
import CreatureStats from './creature-stats';
import { creatureByName, pageCreatures } from '../lib/combat';
import { CampaignLinks } from './campaign-links';
import { dragHint, dropHint, useThingDrag } from './foundry-drag';
import MentionedIn from './mentioned-in';
import { creatureEncounters } from '../lib/backlinks';

type Props = {
  campaign: Campaign;
  pageId: string;
  onClose: () => void;
  onOpen: (hit: SearchHit) => void;
  onPin: (id: string) => void;
};
export default function ReferencePanel({ campaign, pageId, onClose, onOpen, onPin }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [trail, setTrail] = useState<string[]>([pageId]);
  const memory = memoryOf(campaign),
    current = trail[trail.length - 1],
    // A trail step is a page id, or `creature:<name>` when a stat block name was clicked.
    creatureName = current.startsWith('creature:') ? current.slice(9) : '',
    page = creatureName ? undefined : memory.pages.find((page) => page.id === current);
  const creatureNames = useMemo(
    () => bestiaryOf(memoryOf(campaign))?.statblocks.map((b) => b.name),
    [campaign],
  );
  useEffect(() => {
    const d = dialog.current,
      opener = document.activeElement as HTMLElement | null;
    d?.showModal();
    return () => {
      d?.close();
      opener?.focus?.();
    };
  }, []);
  // A link followed from the bottom of one page opens the next at its top.
  useEffect(() => {
    const d = dialog.current;
    d?.scrollTo?.({ top: 0 });
    d?.querySelector('.reference-surface')?.scrollTo?.({ top: 0 });
  }, [current]);
  const bestiary = bestiaryOf(memory),
    creatures = page ? pageCreatures(page, bestiary) : [],
    fights = creatureName ? creatureEncounters(creatureName, bestiary) : [];
  // Each name here drags onto Foundry's map, as it does in prose.
  const drag = useThingDrag(campaign),
    creatureDrag = (cr: { name: string; statblock?: string; base: string; cr: string }) =>
      drag?.({ creature: { name: cr.name, statblock: cr.statblock, base: cr.base, cr: cr.cr } });
  // The body, the stat block and this list each change with the page and sit side by side, so each needs a key of its
  // own: when two shared one, the old page's body stayed on screen under the new title.
  const mentions = (
    <MentionedIn
      key={'mentions-' + current}
      target={current}
      pages={memory.pages}
      notes={memory.notes}
      onOpenPage={(id) => setTrail((ids) => [...ids, id])}
      onOpenNote={(id) => open('Journal', id)}
    />
  );
  const related = page
    ? memory.pages.filter((p) => page.related?.includes(p.id) || p.related?.includes(page.id))
    : [];
  function browse(name: string) {
    onClose();
    onOpen({
      id: '',
      kind: 'Rule',
      title: name,
      body: '',
      status: 'Creature lookup',
      date: '',
      score: 0,
    });
  }
  function open(kind: SearchHit['kind'], id: string) {
    const hit = searchCampaign(campaign, '', kind).find((hit) => hit.id === id);
    if (hit) {
      onClose();
      onOpen(hit);
    }
  }
  return (
    <CampaignLinks.Provider
      value={{
        campaign,
        pages: memory.pages,
        onOpen: (id) => setTrail((ids) => [...ids, id]),
        creatures: creatureNames,
      }}
    >
      <dialog
        className="reference-dialog"
        aria-label="Campaign reference"
        ref={dialog}
        onCancel={onClose}
        onClick={(e) => {
          if (e.target === dialog.current) onClose();
        }}
      >
        <div className="reference-surface">
          <header>
            <button
              className="text-button"
              disabled={trail.length < 2}
              onClick={() => setTrail((ids) => ids.slice(0, -1))}
            >
              <ArrowLeft size={15} />
              Back
            </button>
            <button className="icon-button" aria-label="Close reference" onClick={onClose}>
              <X size={20} />
            </button>
          </header>
          {creatureName ? (
            <>
              <div className="reference-heading">
                <span className="eyebrow">Stat block</span>
                <h2
                  {...creatureDrag(creatureByName(creatureName, bestiary))}
                  title={drag ? dragHint : undefined}
                >
                  {creatureName}
                </h2>
              </div>
              <section className="reference-combat" key={'stats-' + current}>
                <CreatureStats
                  creature={creatureByName(creatureName, bestiary)}
                  pb={bestiary}
                  onBrowse={browse}
                />
              </section>
              {fights.length > 0 && (
                <section className="reference-related">
                  <h3>Fights in</h3>
                  {fights.map((e) => (
                    <button
                      key={e.id}
                      className="text-button"
                      onClick={() => open('Encounter', e.id)}
                    >
                      {e.title}
                      <ArrowUpRight size={13} />
                    </button>
                  ))}
                </section>
              )}
              {mentions}
            </>
          ) : page ? (
            <>
              <div className="reference-heading">
                <span className="eyebrow">
                  {page.kind} · {page.status} · {page.visibility}
                </span>
                <h2
                  {...drag?.({ page })}
                  title={drag ? dropHint(campaign, { page }) || undefined : undefined}
                >
                  {pageName(page)}
                </h2>
                <div className="flow-actions">
                  <button
                    className="button"
                    aria-pressed={memory.pins?.includes(page.id) || false}
                    onClick={() => onPin(page.id)}
                  >
                    <Pin size={14} />
                    {memory.pins?.includes(page.id) ? 'Pinned' : 'Pin'}
                  </button>
                  <button className="button" onClick={() => open('Wiki', page.id)}>
                    Open wiki editor
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
              <article className="reference-body" key={'body-' + page.id}>
                <BookText text={page.body} excludePageId={page.id} />
              </article>
              {creatures.length > 0 && (
                <section className="reference-combat">
                  <h3>Combat profile</h3>
                  {creatures.map((creature) => (
                    <details key={creature.statblock || creature.base} open>
                      <summary {...creatureDrag(creature)} title={drag ? dragHint : undefined}>
                        {creature.name} · CR {creature.cr}
                      </summary>
                      <CreatureStats creature={creature} pb={bestiary} onBrowse={browse} />
                    </details>
                  ))}
                </section>
              )}
              {related.length > 0 && (
                <section className="reference-related">
                  <h3>Related pages</h3>
                  {related.map((p) => (
                    <button
                      key={p.id}
                      className="text-button"
                      onClick={() => setTrail((ids) => [...ids, p.id])}
                      {...drag?.({ page: p })}
                    >
                      {pageName(p)}
                      <ArrowUpRight size={13} />
                    </button>
                  ))}
                </section>
              )}
              {mentions}
              {page.sourceId && memory.notes.some((n) => n.id === page.sourceId) && (
                <footer>
                  <button className="text-button" onClick={() => open('Journal', page.sourceId)}>
                    Open original source note <ArrowUpRight size={14} />
                  </button>
                </footer>
              )}
            </>
          ) : (
            <div className="empty">
              <p>This page is no longer available.</p>
            </div>
          )}
        </div>
      </dialog>
    </CampaignLinks.Provider>
  );
}
