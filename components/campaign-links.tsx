'use client';
import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { memoryOf, type WikiPage } from '../lib/memory';
import type { Campaign } from '../lib/campaign';
import type { GoPlace } from '../lib/go-links';
import { bestiaryOf } from '../lib/homebrew';
import { mentionIndex, splitMentions } from '../lib/wiki-mentions';
import { plainPreview } from '../lib/plain-text';
import { pageName } from '../lib/page-name';
import { dragHint, dropHint, useThingDrag } from './foundry-drag';

// `onOpen` takes a page id, or `creature:<name>` for a stat block (see lib/wiki-mentions). `creatures` names the campaign's
// own stat blocks so prose can link them. With `campaign`, a linked name drags onto Foundry's map (components/foundry-drag).
type Links = {
  campaign?: Campaign;
  pages: WikiPage[];
  onOpen: (id: string) => void;
  onGo?: (place: GoPlace) => void;
  // Opens an encounter in the Combat tab, ready to run; from a play's card, with the play to come back to.
  onFight?: (encounterId: string, playId?: string) => void;
  // Told each time a play's card opens, so one that was never recorded can be asked about later.
  onPlayOpen?: (playId: string) => void;
  creatures?: string[];
};
export const CampaignLinks = createContext<Links | null>(null);
export const useGo = () => useContext(CampaignLinks)?.onGo;
export const useCampaignLinks = () => useContext(CampaignLinks);
export function useCreatureOpener() {
  const links = useContext(CampaignLinks);
  return links ? (name: string) => links.onOpen('creature:' + name) : undefined;
}

// Every piece of text on a page links the same names, so their list is made once, for as long as the wiki stays the same.
let shared: {
  pages: WikiPage[];
  creatures?: string[];
  names: ReturnType<typeof mentionIndex>;
} | null = null;
function namesIn(pages: WikiPage[], creatures?: string[]) {
  if (shared?.pages !== pages || shared.creatures !== creatures)
    shared = { pages, creatures, names: mentionIndex(pages, undefined, creatures) };
  return shared.names;
}
export function useMentionRenderer(excludeId?: string, every = false) {
  const links = useContext(CampaignLinks);
  const pages = links?.pages,
    creatures = links?.creatures;
  const index = useMemo(
    () =>
      !pages
        ? null
        : excludeId
          ? mentionIndex(pages, excludeId, creatures)
          : namesIn(pages, creatures),
    [pages, excludeId, creatures],
  );
  const drag = useThingDrag(links?.campaign);
  // `show` changes how the words look (lib/curly), after the names in them have been found.
  return (text: string, seen: Set<string>, show = (t: string) => t): ReactNode => {
    if (!links || !index) return show(text);
    return splitMentions(text, index, seen, every).map((part, i) => {
      if (part.pageId?.startsWith('creature:')) {
        const name = part.pageId.slice(9),
          block =
            links.campaign &&
            bestiaryOf(memoryOf(links.campaign))?.statblocks.find((b) => b.name === name);
        const props = block
          ? drag?.({ creature: { name, statblock: block.id, base: block.base, cr: block.cr } })
          : null;
        return (
          <button
            type="button"
            key={i}
            className="wiki-mention creature-mention"
            title={'Stat block · ' + name + (props ? '\n' + dragHint : '')}
            onClick={() => links.onOpen(part.pageId!)}
            {...props}
          >
            {show(part.text)}
          </button>
        );
      }
      const page = part.pageId ? links.pages.find((page) => page.id === part.pageId) : undefined;
      const props = page && drag?.({ page });
      return page ? (
        <button
          type="button"
          key={i}
          className="wiki-mention"
          title={
            pageName(page) +
            ' · ' +
            page.status +
            '\n' +
            plainPreview(page.body, 180) +
            (props && links.campaign ? '\n' + dropHint(links.campaign, { page }) : '')
          }
          onClick={() => links.onOpen(page.id)}
          {...props}
        >
          {show(part.text)}
        </button>
      ) : (
        show(part.text)
      );
    });
  };
}
