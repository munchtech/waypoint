// What a live sync sends to Foundry: only the documents whose content changed since the world last reported them, and
// the ones Waypoint no longer has (they go to a GM-only folder; nothing is deleted). Each document Waypoint makes carries
// its campaign and a hash of its content in its flags; the Waypoint Bridge module reports those back (desktop/foundry-bridge).
// Kept apart from lib/foundry-sync.ts so the desktop side can diff without the Markdown renderer.

type Flagged = {
  _id: string;
  name?: string;
  flags: { world: { waypoint: string; waypointHash?: string; waypointCampaign?: string } };
};
export type LiveBundle<D extends Flagged = Flagged> = {
  format: 'waypoint-foundry';
  version: 2;
  campaign: string;
  campaignId: string;
  exported: string;
  folders: D[];
  journal: D[];
  tables: D[];
  actors: D[];
  scenes: (D & { asset?: { id: string; name: string } })[];
  retiredFolders: D[];
  retire?: { type: string; id: string }[];
};
export type ReportedDoc = {
  id: string;
  type: string;
  key: string;
  hash: string;
  campaign: string;
  retired?: boolean;
};

// The part of a live sync a Waypoint key belongs to, so turning a part off never retires what it made.
export function keyPart(key: string) {
  if (key.startsWith('page:')) return 'wiki';
  if (key.startsWith('handout:')) return 'handouts';
  if (key === 'sessions') return 'sessions';
  if (key === 'statblocks' || key.startsWith('actor:')) return 'creatures';
  if (key.startsWith('table:')) return 'tables';
  if (key.startsWith('scene:') || key.startsWith('mapdm:') || key.startsWith('mappins:'))
    return 'maps';
  return null;
}

export function diffBundle<D extends Flagged>(
  bundle: LiveBundle<D>,
  have: ReportedDoc[],
  parts: readonly string[],
  full = false,
) {
  const known = new Map(have.map((d) => [d.id, d]));
  let same = 0;
  const changed = <T extends D>(list: T[]) =>
    list.filter((d) => {
      const k = known.get(d._id);
      const fresh = full || !k || k.retired || k.hash !== d.flags.world.waypointHash;
      if (!fresh) same++;
      return fresh;
    });
  const out: LiveBundle<D> = {
    ...bundle,
    folders: changed(bundle.folders),
    journal: changed(bundle.journal),
    tables: changed(bundle.tables),
    actors: changed(bundle.actors),
    scenes: changed(bundle.scenes),
  };
  const ids = new Set(
    [bundle.folders, bundle.journal, bundle.tables, bundle.actors, bundle.scenes].flatMap((l) =>
      l.map((d) => d._id),
    ),
  );
  const retire = have.filter((d) => {
    const part = keyPart(d.key);
    return (
      d.campaign === bundle.campaignId &&
      !d.retired &&
      !ids.has(d.id) &&
      d.type !== 'Folder' &&
      !!part &&
      parts.includes(part)
    );
  });
  out.retire = retire.map((d) => ({ type: d.type, id: d.id }));
  out.retiredFolders = retire.length
    ? bundle.retiredFolders.filter((f) =>
        retire.some((r) => r.type === (f as unknown as { type: string }).type),
      )
    : [];
  const send =
    out.folders.length +
    out.journal.length +
    out.tables.length +
    out.actors.length +
    out.scenes.length;
  return { bundle: out, send, same, retire: retire.length, empty: !send && !retire.length };
}
