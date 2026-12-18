// The window's side of the Foundry live link (/api/foundry/...): turning the bridge on and off, pairing, queuing commands
// for a world and sending a campaign's changes. Kept free of electron so the tests and the UI harness run it as it is;
// desktop/routes/foundry.ts gives it the app's file, version and save dialog.
import { diffBundle, type LiveBundle } from '../lib/foundry-diff';
import { bridgeCore, bridgeManifest, bridgeScript, syncCommand } from '../lib/foundry-module';
import { FoundryBridge, storeZip, type BridgeSaved, type ReportedDoc } from './foundry-bridge';

type Req = { path: string; method: string; body?: string };
type Res = { status: number; body: unknown };
export type FoundryLinkDeps = {
  load?: () => Partial<BridgeSaved> | null;
  save?: (saved: BridgeSaved) => void;
  version: string;
  // Asks where to save the module's zip and writes it; the path, or null if the DM cancelled.
  saveZip: (zip: Buffer, name: string) => Promise<string | null>;
  // Waypoint's sound library (desktop/data/sounds), which worlds may load sounds from.
  soundDir?: string;
  port?: number;
  wait?: number;
  now?: () => number;
};

// What the window may ask a world to do. Sync goes through /api/foundry/sync, which sends only what changed.
const commandTypes = [
  'show',
  'scene',
  'chat',
  'roll',
  'combat',
  'turn',
  'list',
  'tag',
  'characters',
  'brief',
  'sound',
  'session',
  'request',
  // A fight's hidden tokens shown, the party's tokens brought to it, the game paused or not, and Foundry's own sounds.
  'reveal',
  'party',
  'pause',
  'sounds',
  'playsound',
  // What the party got at wrap-up, onto the character sheets.
  'rewards',
];

export function moduleFiles(base: string) {
  const manifest = bridgeManifest(base);
  return {
    manifest,
    files: {
      'module.json': JSON.stringify(manifest, null, 2),
      'scripts/waypoint-bridge.js': bridgeScript(base),
    },
  };
}

// Pictures a command brings for Foundry (a fight's token art) go to the bridge, which hands each over once when the
// module asks; the command goes on without them.
function takeAssets<T extends object>(bridge: FoundryBridge, c: T): T {
  const a = (c as { assets?: unknown }).assets;
  if (!a || typeof a !== 'object') return c;
  for (const [id, data] of Object.entries(a as Record<string, unknown>))
    if (typeof data === 'string') bridge.putAsset(id, data);
  const rest = { ...c } as T & { assets?: unknown };
  delete rest.assets;
  return rest;
}

export function foundryLink(deps: FoundryLinkDeps) {
  const bridge = new FoundryBridge({
    load: deps.load,
    save: deps.save,
    version: deps.version,
    module: moduleFiles,
    core: bridgeCore,
    soundDir: deps.soundDir,
    wait: deps.wait,
    now: deps.now,
  });
  const now = deps.now || Date.now;
  // What a sync queued but the world has not confirmed yet, so a second sync before it reports back doesn't send it all again.
  const pending = new Map<string, { at: number; docs: Map<string, ReportedDoc> }>();
  const reported = (pairing: string) => {
    const hello = bridge.hello(pairing);
    if (!hello) return null;
    const p = pending.get(pairing);
    if (!p || p.at < hello.at) {
      pending.delete(pairing);
      return hello.docs;
    }
    const docs = new Map(hello.docs.map((d) => [d.id, d]));
    for (const [id, d] of p.docs) docs.set(id, d);
    return [...docs.values()];
  };

  const route = async (req: Req): Promise<Res | undefined> => {
    if (!req.path.startsWith('/api/foundry/')) return undefined;
    const at = req.path.slice('/api/foundry/'.length);
    const b = (req.method === 'POST' ? JSON.parse(req.body || '{}') : {}) as Record<
      string,
      unknown
    >;
    const pairing = typeof b.pairing === 'string' ? b.pairing : '';
    const ok = (body: unknown) => ({ status: 200, body });
    const bad = (error: string, status = 400) => ({ status, body: { error } });
    if (at === 'status') return ok(bridge.status());
    if (at === 'poll') return ok({ events: bridge.drain(), status: bridge.status() });
    if (req.method !== 'POST') return bad('Unknown Foundry action.', 404);
    if (at === 'bridge') {
      if (b.on === true) return ok(await bridge.start(deps.port));
      await bridge.stop();
      return ok(bridge.status());
    }
    if (at === 'pair-code') {
      if (!bridge.status().on) await bridge.start(deps.port);
      if (!bridge.status().on)
        return bad(bridge.status().error || 'The live link could not start.');
      bridge.pairCode();
      return ok(bridge.status());
    }
    if (at === 'cancel-code') {
      bridge.cancelCode();
      return ok(bridge.status());
    }
    if (at === 'unpair') {
      bridge.unpair(pairing);
      pending.delete(pairing);
      return ok(bridge.status());
    }
    if (at === 'module') {
      const files = moduleFiles(bridge.base).files;
      const zip = storeZip(
        Object.entries(files).map(([name, body]) => ({ name, data: Buffer.from(body) })),
      );
      const saved = await deps.saveZip(zip, 'waypoint-bridge.zip');
      return ok({ saved: !!saved, path: saved || '' });
    }
    if (at === 'send') {
      const list = Array.isArray(b.commands) ? b.commands.slice(0, 20) : [];
      const commands = list
        .filter(
          (c): c is { type: string } =>
            !!c && typeof c === 'object' && commandTypes.includes((c as { type: string }).type),
        )
        .map((c) => takeAssets(bridge, c));
      if (!commands.length) return bad('Nothing to send.');
      try {
        return ok({ seqs: bridge.send(pairing, commands) });
      } catch (e) {
        return bad((e as Error).message);
      }
    }
    if (at === 'drop') {
      const drop = b.drop;
      if (typeof b.id !== 'string' || !drop || typeof drop !== 'object' || Array.isArray(drop))
        return bad('That is not a creature to drag.');
      if (!bridge.putDrop(b.id, takeAssets(bridge, drop as Record<string, unknown>)))
        return bad('That drag has no id.');
      return ok({ kept: true });
    }
    if (at === 'sync') {
      const bundle = b.bundle as LiveBundle | undefined;
      if (!bundle || bundle.format !== 'waypoint-foundry' || !Array.isArray(bundle.journal))
        return bad('That is not a Waypoint campaign.');
      const have = reported(pairing);
      if (!have) return ok({ offline: true });
      const parts = Array.isArray(b.parts) ? b.parts.filter((p) => typeof p === 'string') : [];
      const diff = diffBundle(bundle, have, parts, b.full === true);
      if (diff.empty) return ok({ seq: 0, send: 0, same: diff.same, retire: 0 });
      // Map images go over once; the window sends them only when asked.
      const assets = (b.assets && typeof b.assets === 'object' ? b.assets : {}) as Record<
        string,
        unknown
      >;
      const need: string[] = [];
      // Map pictures, and the token pictures of the actors going over.
      const wanted = [
        ...diff.bundle.scenes.map((s) => s.asset?.id),
        ...diff.bundle.actors.map((a) => (a as { art?: { id?: string } }).art?.id),
      ];
      for (const id of new Set(wanted)) {
        if (!id || bridge.hasAsset(id)) continue;
        if (typeof assets[id] === 'string' && bridge.putAsset(id, assets[id] as string)) continue;
        need.push(id);
      }
      if (need.length) return ok({ need });
      let seq: number;
      try {
        [seq] = bridge.send(pairing, [{ type: syncCommand, bundle: diff.bundle }]);
      } catch (e) {
        return bad((e as Error).message);
      }
      const p = pending.get(pairing) || { at: 0, docs: new Map<string, ReportedDoc>() };
      p.at = now();
      const each = (type: string, list: LiveBundle['journal']) => {
        for (const d of list)
          p.docs.set(d._id, {
            id: d._id,
            type,
            key: d.flags.world.waypoint,
            hash: d.flags.world.waypointHash || '',
            campaign: d.flags.world.waypointCampaign || bundle.campaignId,
          });
      };
      each('Folder', diff.bundle.folders);
      each('JournalEntry', diff.bundle.journal);
      each('RollTable', diff.bundle.tables);
      each('Actor', diff.bundle.actors);
      each('Scene', diff.bundle.scenes);
      for (const r of diff.bundle.retire || []) {
        const d = have.find((x) => x.id === r.id);
        if (d) p.docs.set(d.id, { ...d, retired: true });
      }
      pending.set(pairing, p);
      return ok({ seq, send: diff.send, same: diff.same, retire: diff.retire });
    }
    return bad('Unknown Foundry action.', 404);
  };

  return {
    bridge,
    route,
    autostart: async () => {
      if (bridge.wantsOn) await bridge.start(deps.port);
    },
    stop: () => bridge.stop(false),
  };
}
