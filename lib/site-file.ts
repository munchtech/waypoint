// Where each campaign's player site is written. Every campaign keeps its own file, so sending from one campaign never
// overwrites another's site. Older versions kept one path for the whole app; that file is handed to the campaign whose
// site it already holds (same page title), and no other campaign can claim it.
export type SiteStore = { path?: string; campaigns?: Record<string, string> };

// The page title of a written site.html, which is the campaign's site title.
function titleOf(html: string) {
  const m = /<title>([^<]*)<\/title>/.exec(html);
  return m ? m[1].trim() : '';
}
// A file name from the campaign name: "The Drowned Coast" becomes the-drowned-coast.html.
export function siteFileName(name: string) {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return (slug || 'player-site') + '.html';
}
// The saved path for a campaign, if it has one. The old single path is claimed when the page already there is this
// campaign's (its title matches); the store comes back changed so the caller can save the claim.
export function sitePathFor(
  store: SiteStore,
  campaignId: string,
  html: string,
  legacyHtml: string | null,
): { path: string; store: SiteStore } {
  const own = store.campaigns?.[campaignId];
  if (own) return { path: own, store };
  if (
    store.path &&
    legacyHtml !== null &&
    titleOf(legacyHtml) &&
    titleOf(legacyHtml) === titleOf(html)
  ) {
    const next: SiteStore = { campaigns: { ...store.campaigns, [campaignId]: store.path } };
    return { path: store.path, store: next };
  }
  return { path: '', store };
}
export function rememberSitePath(store: SiteStore, campaignId: string, file: string): SiteStore {
  return { ...store, campaigns: { ...store.campaigns, [campaignId]: file } };
}
