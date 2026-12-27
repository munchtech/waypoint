import { useState } from 'react';
import { z } from 'zod';
import type { Campaign } from '../lib/campaign';
import { memoryOf, wikiPage, type WikiPage } from '../lib/memory';

// A page being edited. It may not have a name yet. It remembers where its clock was when it was opened, because the hub
// and Foundry tick clocks too, and saving the page must not turn one of those back.
const wikiDraft = wikiPage.extend({ title: z.string(), clockWas: z.number().optional() });
export type WikiPageDraft = z.infer<typeof wikiDraft>;

// The draft as a page, with the saved page's clock unless the DM moved it in the draft.
export function pageOf({ clockWas, ...page }: WikiPageDraft, saved?: WikiPage): WikiPage {
  return page.clock && saved?.clock && page.clock.progress === clockWas
    ? { ...page, clock: { ...page.clock, progress: saved.clock.progress } }
    : page;
}
const draftOf = (page: WikiPage): WikiPageDraft => ({
  ...structuredClone(page),
  ...(page.clock ? { clockWas: page.clock.progress } : {}),
});

export function useWikiDraft(campaign: Campaign, initialId?: string) {
  const prefix = 'waypoint-wiki-draft:' + campaign.id + ':',
    indexKey = prefix + 'last';
  const savedPage = (id?: string) => memoryOf(campaign).pages.find((page) => page.id === id);
  // The edits kept for a page, with its clock as it is now.
  function kept(id: string | null | undefined) {
    if (!id) return null;
    try {
      const parsed = wikiDraft.safeParse(JSON.parse(localStorage.getItem(prefix + id) || 'null'));
      if (!parsed.success) return null;
      const draft = parsed.data,
        saved = savedPage(id);
      return saved?.clock && draft.clock?.progress === draft.clockWas
        ? { ...pageOf(draft, saved), clockWas: saved.clock.progress }
        : draft;
    } catch {
      return null;
    }
  }
  function forget(id: string) {
    localStorage.removeItem(prefix + id);
    if (localStorage.getItem(indexKey) === id) localStorage.removeItem(indexKey);
  }
  const [loaded] = useState(() => {
    try {
      return kept(initialId || localStorage.getItem(indexKey));
    } catch {
      return null;
    }
  });
  const [draft, setDraftState] = useState<WikiPageDraft | null>(() => {
    const page = savedPage(initialId);
    return loaded || (page ? draftOf(page) : null);
  });
  const [recovered, setRecovered] = useState(!!loaded);
  const [failure, setFailure] = useState('');
  const saved = savedPage(draft?.id);
  const isEdited = (value: WikiPageDraft, page?: WikiPage) =>
    !page || JSON.stringify(page) !== JSON.stringify(pageOf(value, page));
  function setDraft(value: WikiPageDraft | null) {
    setDraftState(value);
    if (!value) return;
    try {
      if (isEdited(value, savedPage(value.id))) {
        localStorage.setItem(prefix + value.id, JSON.stringify(value));
        localStorage.setItem(indexKey, value.id);
      } else forget(value.id);
      setFailure('');
    } catch {
      setFailure(
        'Local draft recovery is unavailable. Save this page or copy your edits before leaving.',
      );
    }
  }
  // Opens a saved page, with the edits kept for it if there are any.
  function openPage(page: WikiPage) {
    const edits = kept(page.id);
    setRecovered(!!edits);
    setDraft(edits || draftOf(page));
  }
  // Closes the draft and drops its kept edits, after saving it.
  function clearDraft() {
    if (draft) {
      try {
        forget(draft.id);
      } catch {
        setFailure('The page is saved, but its local recovery copy could not be cleared.');
      }
    }
    setDraftState(null);
  }
  // Drops the edits: back to the saved page as it is now, or closed when it was never saved.
  function discardEdits() {
    setRecovered(false);
    if (saved) setDraft(draftOf(saved));
    else clearDraft();
  }
  return {
    draft,
    setDraft,
    openPage,
    clearDraft,
    discardEdits,
    edited: !!draft && isEdited(draft, saved),
    failure,
    recovered,
  };
}
