'use client';
// The Foundry live link in the window: the panel that sets it up and syncs (Share & export → Foundry VTT, and the dialog
// the sidebar's Foundry button opens), the buttons that show things or run a fight in Foundry, Foundry's chat in the
// table log, and the keeper that turns what comes back from Foundry into campaign changes.
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Dices,
  Eye,
  FileDown,
  Import,
  MapPin,
  Pause,
  Play,
  PlugZap,
  RefreshCw,
  Send,
  SkipBack,
  SkipForward,
  Square,
  Swords,
  Unplug,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type { BridgeEvent, PairingStatus } from '../desktop/foundry-bridge';
import type { Campaign, Session } from '../lib/campaign';
import type { DiceSpec } from '../lib/dice';
import type { EncounterCreature } from '../lib/combat';
import { memoryOf, type FoundryPin } from '../lib/memory';
import { htmlToMarkdown } from '../lib/foundry-html';
import {
  currentSessionOf,
  directorBrief,
  markFromTable,
  revealPage,
  sessionCapture,
  tickClock,
} from '../lib/foundry-director';
import { encounterXP } from '../lib/playbook';
import {
  addFoundryEdit,
  addFoundryLog,
  addFoundryPin,
  foundryCharacters,
  foundryDocId,
  foundryOf,
  importFoundryCharacters,
  importFoundryEntries,
  livePartLabels,
  liveParts,
  logEntryFrom,
  moveFoundryPin,
  resolveFoundryEdit,
  resolveFoundryPin,
  setFoundry,
  type FoundryCharacter,
  type FoundryEntry,
  type LivePart,
  type TableEvent,
} from '../lib/foundry-sync';
import {
  fightCommand,
  foundryCall,
  foundryDo,
  foundryFormula,
  gameLink,
  onFoundryEvents,
  pairingFor,
  pauseFoundry,
  soundFits,
  type FoundrySound,
  refreshFoundry,
  followScene,
  readyShowDrop,
  showInFoundry,
  syncCampaign,
  useFoundryLive,
} from '../lib/foundry-live';
import { loadBase } from './creature-stats';
import { savedScene, sceneChanged } from '../lib/scene-now';
import { guessMap, linkedMap, linkSceneMap, sceneMapFor } from '../lib/scene-maps';

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const clock = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// The world this campaign is linked to, and whether it is open in Foundry now.
export function useFoundryWorld(campaign: Campaign) {
  const live = useFoundryLive();
  const pairing = pairingFor(live.status, campaign);
  return { live, pairing, online: !!(live.status?.on && pairing?.online) };
}

// What the window keeps doing while Waypoint is open: Foundry chat into the table log, journal edits made in Foundry for
// the DM to review, linking a newly paired world, and syncing campaigns that keep Foundry up to date.
export function FoundryKeeper({
  campaign,
  session,
  setCampaigns,
}: {
  campaign: Campaign;
  session: Session;
  setCampaigns: Dispatch<SetStateAction<Campaign[]>>;
}) {
  const { pairing, online } = useFoundryWorld(campaign);
  const latest = useRef({ campaign, session });
  useEffect(() => {
    latest.current = { campaign, session };
  });
  useEffect(
    () =>
      onFoundryEvents((events) => {
        const { campaign: open, session: now } = latest.current;
        const linked = (c: Campaign, world: string) => foundryOf(c).world === world;
        let cur = open;
        for (const e of events) {
          if (e.type === 'chat')
            setCampaigns((cs) =>
              cs.map((c) => {
                if (!linked(c, e.world)) return c;
                const sessionId = c.id === open.id ? now.id : c.sessions.find((s) => !s.done)?.id;
                const entry = logEntryFrom(e as unknown as TableEvent, sessionId);
                return entry ? addFoundryLog(c, [entry]) : c;
              }),
            );
          if (e.type === 'page')
            setCampaigns((cs) =>
              cs.map((c) =>
                c.id === e.campaign
                  ? addFoundryEdit(c, e as Parameters<typeof addFoundryEdit>[1])
                  : c,
              ),
            );
          // A pin dragged in Foundry moves on the map; a note added there waits to become a pin.
          if (e.type === 'pin' || e.type === 'note')
            setCampaigns((cs) =>
              cs.map((c) =>
                c.id !== e.campaign
                  ? c
                  : e.type === 'pin'
                    ? moveFoundryPin(c, e as Parameters<typeof moveFoundryPin>[1])
                    : addFoundryPin(c, e as Parameters<typeof addFoundryPin>[1]),
              ),
            );
          // A world paired while a campaign with no world is open becomes that campaign's world.
          if (e.type === 'paired')
            setCampaigns((cs) =>
              cs.map((c) =>
                c.id === open.id && !foundryOf(c).world
                  ? setFoundry(c, {
                      world: e.world,
                      title: typeof e.title === 'string' ? e.title.slice(0, 200) : e.world,
                    })
                  : c,
              ),
            );
          // A world that opens again has missed what changed while it was closed.
          if (e.type === 'hello' && linked(open, e.world) && foundryOf(open).auto)
            void syncCampaign(open, e.pairing).catch(() => {});
          if (linked(open, e.world)) cur = director(cur, e);
        }
      }),
    [setCampaigns],
  );
  // The Waypoint Director in Foundry (lib/foundry-module-table): what it asks for, and what the GM does at the table
  // there, for the open campaign. The brief goes again whenever what it says changes.
  const briefs = useRef<Record<string, string>>({});
  const change = (fn: (c: Campaign) => Campaign, id: string) =>
    setCampaigns((cs) => cs.map((c) => (c.id === id ? fn(c) : c)));
  const tell = (pairing: string, text: string) =>
    foundryDo(pairing, [{ type: 'chat', text, whisper: true, alias: 'Waypoint' }]).catch(() => {});
  function director(c: Campaign, e: BridgeEvent): Campaign {
    const tick = { kind: e.kind, id: e.id, delta: e.delta },
      mark = { kind: e.kind, text: e.text },
      ended = { session: e.session, stats: e.stats, started: e.started, ended: e.ended };
    const p = e.pairing;
    const str = (v: unknown, max = 120) => (typeof v === 'string' ? v.slice(0, max) : '');
    // Commands wait a moment, for the poll that brought these events to update which worlds are open.
    const later = (fn: () => unknown) => setTimeout(() => void fn(), 50);
    if (e.type === 'hello' || e.type === 'want-brief') later(() => sendBrief(c, p, '', true));
    if (e.type === 'clock') {
      const { campaign, alert } = tickClock(c, tick);
      if (campaign === c) return c;
      change((x) => tickClock(x, tick).campaign, c.id);
      later(() => sendBrief(campaign, p, alert));
      return campaign;
    }
    if (e.type === 'reveal') {
      const id = str(e.pageId),
        next = revealPage(c, id);
      if (next !== c) change((x) => revealPage(x, id), c.id);
      later(async () => {
        try {
          await syncCampaign(next, p);
          await foundryDo(p, [
            { type: 'show', id: foundryDocId(next, 'page:' + id), sound: 'reveal' },
          ]);
          await sendBrief(next, p);
        } catch (err) {
          await tell(
            p,
            'Waypoint could not show that page: ' + errorText(err, 'it did not answer.'),
          );
        }
      });
      return next;
    }
    if (e.type === 'mark') {
      const next = markFromTable(c, mark);
      if (next !== c) change((x) => markFromTable(x, mark), c.id);
      return next;
    }
    if (e.type === 'session' && e.action === 'start' && str(e.session)) {
      const session = { id: str(e.session), started: str(e.started, 40) };
      change((x) => setFoundry(x, { session }), c.id);
      return setFoundry(c, { session });
    }
    if (e.type === 'session' && e.action === 'end') {
      change((x) => sessionCapture(x, ended), c.id);
      return sessionCapture(c, ended);
    }
    if (e.type === 'scene-view' && typeof e.map === 'string' && foundryOf(c).viewing !== e.map) {
      const viewing = str(e.map);
      change((x) => setFoundry(x, { viewing }), c.id);
      return setFoundry(c, { viewing });
    }
    if (e.type === 'time' && typeof e.worldTime === 'number' && Number.isFinite(e.worldTime)) {
      const time = e.worldTime;
      change((x) => setFoundry(x, { time }), c.id);
      return setFoundry(c, { time });
    }
    if (e.type === 'ambience-pick' && str(e.map)) {
      const map = str(e.map),
        sound = str(e.sound, 40);
      const pick = (x: Campaign) =>
        setFoundry(x, { ambience: { ...foundryOf(x).ambience, [map]: sound } });
      change(pick, c.id);
      return pick(c);
    }
    if (e.type === 'want-fight') {
      const enc = memoryOf(c).playbook?.encounters.find((x) => x.id === e.encounter);
      later(async () => {
        try {
          if (!enc) throw Error('that encounter is not in the playbook any more.');
          const party = (memoryOf(c).roster || []).length;
          const cmd = await fightCommand(c, enc.id, enc.creatures, loadBase, {
            notes: {
              title: enc.title,
              tactics: enc.tactics,
              exit: enc.exit,
              xp: encounterXP(enc),
              party,
            },
            scene: str(e.scene),
          });
          await foundryDo(p, [cmd]);
        } catch (err) {
          await tell(
            p,
            'Waypoint could not start that fight: ' + errorText(err, 'it did not answer.'),
          );
        }
      });
    }
    return c;
  }
  // The Director's brief; the same brief isn't sent twice, unless the module asked for it.
  async function sendBrief(c: Campaign, pairing: string, alert = '', asked = false) {
    const brief = directorBrief(c);
    const key = JSON.stringify({ ...brief, at: '' });
    if (!alert && !asked && briefs.current[pairing] === key) return;
    briefs.current[pairing] = key;
    try {
      await foundryDo(pairing, [{ type: 'brief', brief, ...(alert ? { alert } : {}) }]);
    } catch {
      // A world without the Director (Waypoint Bridge 1.0), or one that just closed: asked again when it opens.
      delete briefs.current[pairing];
    }
  }
  // Keeping Foundry up to date: a quiet sync a moment after the DM stops editing what goes to Foundry.
  const synced = useRef<Campaign | null>(null);
  const id = pairing?.id,
    auto = !!foundryOf(campaign).auto;
  useEffect(() => {
    if (!id || !online || !auto) return;
    const was = synced.current;
    if (was && sameContent(was, campaign)) return;
    const t = setTimeout(() => {
      synced.current = campaign;
      void syncCampaign(campaign, id).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, [campaign, id, online, auto]);
  // Foundry following the scene: when the table moves to another scene here, Foundry shows that scene's map.
  useEffect(() => {
    if (!id || !online) return;
    const go = (e: Event) => {
      const { campaign: c, session: s } = latest.current;
      if ((e as CustomEvent<string>).detail !== s.id) return;
      const f = foundryOf(c);
      if (!f.follow || !f.parts.includes('maps')) return;
      const map = sceneMapFor(c, s.id, savedScene(s.id));
      if (map) void followScene(c, id, map);
    };
    window.addEventListener(sceneChanged, go);
    return () => window.removeEventListener(sceneChanged, go);
  }, [id, online]);
  const briefKey = online && id ? id : '';
  useEffect(() => {
    if (!briefKey) return;
    const t = setTimeout(() => void sendBrief(campaign, briefKey), 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign, briefKey]);
  return null;
}
// Whether two copies of a campaign would send the same to Foundry: everything but the live link's own records.
function sameContent(a: Campaign, b: Campaign) {
  if (a.id !== b.id || a.name !== b.name || a.sessions !== b.sessions) return false;
  const ma = memoryOf(a) as Record<string, unknown>,
    mb = memoryOf(b) as Record<string, unknown>;
  const keys = new Set([...Object.keys(ma), ...Object.keys(mb)]);
  keys.delete('foundry');
  return [...keys].every((k) => ma[k] === mb[k]);
}

// The sidebar's Foundry button: shown once the live link is on or a world is paired.
// Opens this campaign's Foundry game in the browser. In the sidebar it shows while the game is closed.
export function FoundryGameLink({
  campaign,
  className = 'text-button',
  closedOnly = false,
}: {
  campaign: Campaign;
  className?: string;
  closedOnly?: boolean;
}) {
  const { pairing, online } = useFoundryWorld(campaign);
  const href = gameLink(pairing);
  if (!href || (closedOnly && online)) return null;
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noreferrer"
      title={'Opens ' + href + ' in your browser'}
    >
      <ArrowUpRight size={15} /> Open game
    </a>
  );
}

export function FoundryStatusButton({
  campaign,
  onOpen,
}: {
  campaign: Campaign;
  onOpen: () => void;
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const s = live.status;
  if (!s || (!s.on && !s.pairings.length)) return null;
  const sync = pairing ? live.sync[pairing.id] : undefined;
  // Foundry opened before Waypoint and runs its add-on's older built-in copy (desktop/foundry-bridge.ts, coreBehind).
  const behind = online && !!pairing?.hello?.behind;
  const label = !s.on
    ? 'Live link off'
    : !pairing
      ? s.pairings.length
        ? 'No world for this campaign'
        : 'Waiting to pair'
      : online
        ? sync?.busy
          ? 'Syncing…'
          : sync?.error
            ? 'Sync problem'
            : behind
              ? 'Reload Foundry (F5)'
              : pairing.title || pairing.world
        : (pairing.title || pairing.world) + ' is closed';
  return (
    <button
      className={
        'navitem foundry-status' +
        (online ? ' online' : '') +
        (sync?.error || behind ? ' problem' : '')
      }
      aria-label={'Foundry VTT: ' + label}
      title={
        sync?.error ||
        (behind
          ? 'Foundry opened before Waypoint, so it runs the older Waypoint Bridge it was installed with. Reload the Foundry page (F5) while Waypoint is open.'
          : 'Foundry VTT live link')
      }
      onClick={onOpen}
    >
      <span className="foundry-dot" aria-hidden="true" />
      <span>
        Foundry
        <small>{label}</small>
      </span>
    </button>
  );
}

// The live link's panel: turning it on, installing the module, pairing worlds, and what this campaign sends.
export function FoundryLivePanel({
  campaign,
  update,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const [busy, setBusy] = useState(''),
    [note, setNote] = useState(''),
    [entries, setEntries] = useState<FoundryEntry[] | null>(null),
    [chosen, setChosen] = useState<string[]>([]),
    [heroes, setHeroes] = useState<FoundryCharacter[] | null>(null),
    [picked, setPicked] = useState<string[]>([]);
  const s = live.status,
    f = foundryOf(campaign),
    sync = pairing ? live.sync[pairing.id] : undefined;
  const run = async (what: string, fn: () => Promise<string | void>) => {
    setBusy(what);
    setNote('');
    try {
      const said = await fn();
      if (said) setNote(said);
    } catch (e) {
      setNote(errorText(e, 'That did not work.'));
    } finally {
      setBusy('');
      void refreshFoundry();
    }
  };
  const syncNow = (full: boolean) =>
    run(full ? 'full' : 'sync', async () => {
      if (!pairing) return;
      if (f.auto === undefined) update((c) => setFoundry(c, { auto: true }));
      const r = await syncCampaign(campaign, pairing.id, full);
      return r.seq
        ? 'Sent ' +
            r.send +
            ' to Foundry' +
            (r.retire
              ? ', and moved ' + r.retire + ' Waypoint no longer has to “Removed from Waypoint”'
              : '') +
            '.'
        : 'Foundry already has everything.';
    });
  const pending = f.edits;
  const mem = memoryOf(campaign);
  const wikiIds = new Set(mem.pages.map((p) => p.id));
  const partyNames = new Set((mem.roster || []).map((r) => r.name.trim().toLowerCase()));
  // A note added in Foundry becomes a pin; a party pin's note is tagged as that pin first, so the next sync keeps it.
  const takePin = (p: FoundryPin, as: 'dm' | 'party' | null) =>
    run('pin', async () => {
      const r = resolveFoundryPin(campaign, p.id, as);
      if (r.full) return 'That map has as many pins as it can hold.';
      if (r.pin && as === 'party' && pairing && online)
        await foundryDo(pairing.id, [
          { type: 'tag', scene: p.scene, id: p.id, key: 'pin:' + p.map + ':' + r.pin.id },
        ]).catch(() => {});
      update((c) => resolveFoundryPin(c, p.id, as).campaign);
      if (!r.pin) return '';
      return as === 'party'
        ? 'Pinned for the party. The note in Foundry is that pin now.'
        : 'Pinned for you only. The note in Foundry stays yours.';
    });
  return (
    <section className="campaign-book-panel foundry-live" aria-label="Foundry live link">
      <div className="foundry-live-head">
        <h4>
          <PlugZap size={16} /> Live link
        </h4>
        <span className={'foundry-pill' + (online ? ' online' : '')} role="status">
          {!s
            ? 'Checking…'
            : !s.on
              ? 'Off'
              : online
                ? 'Connected to ' + (pairing!.title || pairing!.world)
                : pairing
                  ? (pairing.title || pairing.world) + ' is not open'
                  : 'Listening on this computer'}
        </span>
        <button
          className="button"
          disabled={!!busy || !s}
          onClick={() =>
            run('power', async () => {
              await foundryCall('bridge', { on: !s?.on });
            })
          }
        >
          {s?.on ? 'Turn off' : 'Turn on the live link'}
        </button>
      </div>
      <p className="muted">
        Waypoint and the Waypoint Bridge module in your Foundry world talk directly on this computer
        (127.0.0.1); nothing goes over the internet. DM-only pages and pins stay GM-only in Foundry.
      </p>
      {s?.error && <p className="book-message">{s.error}</p>}
      {live.error && <p className="book-message">{live.error}</p>}
      {s?.on && (
        <details className="foundry-setup" open={!s.pairings.length}>
          <summary>Set up a Foundry world</summary>
          <ol className="foundry-steps">
            <li>
              In Foundry’s setup screen, open Add-on Modules → Install Module and paste this
              manifest URL at the bottom:
              <span className="foundry-manifest">
                <code>{s.manifest}</code>
                <button
                  className="text-button"
                  onClick={() =>
                    void navigator.clipboard.writeText(s.manifest).then(
                      () => setNote('Manifest URL copied.'),
                      () => setNote('Select the address and copy it.'),
                    )
                  }
                >
                  <Copy size={13} /> Copy
                </button>
              </span>
              <small>
                Foundry that runs elsewhere (a hosted server)?{' '}
                <button
                  className="text-button"
                  disabled={!!busy}
                  onClick={() =>
                    run('zip', async () => {
                      const r = await foundryCall<{ saved: boolean; path: string }>('module', {});
                      return r.saved
                        ? 'Saved ' +
                            r.path +
                            '. Unzip it into that Foundry’s Data/modules folder, or on The Forge bring it in with the Import Wizard.'
                        : '';
                    })
                  }
                >
                  <FileDown size={13} /> Save the module as a zip
                </button>{' '}
                and add it to that server’s modules. On The Forge, the manifest URL can’t work (it
                points at this computer): on forge-vtt.com open My Foundry → Import Wizard, turn off
                installing found packages from the Bazaar, choose the zip, then restart the game.
                Play in a browser on this computer, so the module can reach Waypoint.
              </small>
            </li>
            <li>Open your world, and in Manage Modules turn on “Waypoint Bridge”.</li>
            <li>
              {s.code ? (
                <>
                  In Foundry, as the GM: Game Settings → Configure Settings → Waypoint Bridge, click
                  “Pair” and type this code:
                  <span className="foundry-code" aria-label="Pairing code">
                    {s.code.code}
                  </span>
                  <small>
                    Use it before {clock(s.code.expires)}. It works once.{' '}
                    <button
                      className="text-button"
                      onClick={() =>
                        run('code', () => foundryCall('cancel-code', {}).then(() => ''))
                      }
                    >
                      Cancel the code
                    </button>
                  </small>
                </>
              ) : (
                <>
                  <button
                    className="button primary"
                    disabled={!!busy}
                    onClick={() => run('code', () => foundryCall('pair-code', {}).then(() => ''))}
                  >
                    Make a pairing code
                  </button>{' '}
                  and type it into Foundry when the module asks.
                </>
              )}
            </li>
          </ol>
        </details>
      )}
      {!!s?.pairings.length && (
        <fieldset className="foundry-worlds">
          <legend>Paired worlds</legend>
          {s.pairings.map((p) => (
            <div className="foundry-world" key={p.id}>
              <label>
                <input
                  type="radio"
                  name={'foundry-world-' + campaign.id}
                  checked={pairing?.id === p.id && f.world === p.world}
                  onChange={() =>
                    update((c) => setFoundry(c, { world: p.world, title: p.title || p.world }))
                  }
                />
                <strong>{p.title || p.world}</strong>
              </label>
              <span
                className={'foundry-dot' + (p.online && s.on ? ' online' : '')}
                aria-hidden="true"
              />
              <small>
                {p.online && s.on
                  ? 'Open now'
                  : 'Last seen ' + (p.seen ? new Date(p.seen).toLocaleString() : 'never')}
                {p.hello ? ' · Foundry ' + p.hello.foundry + ' · ' + p.hello.system : ''}
                {' · ' + p.docs + ' from Waypoint'}
              </small>
              {gameLink(p) && (
                <a
                  className="text-button"
                  href={gameLink(p)!}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={'Open ' + (p.title || p.world) + ' in your browser'}
                  title={'Opens ' + gameLink(p) + ' in your browser'}
                >
                  <ArrowUpRight size={13} /> Open game
                </a>
              )}
              <button
                className="text-button"
                disabled={!!busy}
                aria-label={'Unpair ' + (p.title || p.world)}
                onClick={() =>
                  run('unpair', () =>
                    foundryCall('unpair', { pairing: p.id }).then(
                      () => 'Unpaired. What Waypoint made in that world stays there.',
                    ),
                  )
                }
              >
                <Unplug size={13} /> Unpair
              </button>
            </div>
          ))}
          {!f.world && s.pairings.length > 1 && (
            <p className="muted tiny">Choose the world this campaign plays in.</p>
          )}
        </fieldset>
      )}
      {pairing && (
        <div className="foundry-sync">
          <fieldset>
            <legend>Send to {pairing.title || pairing.world}</legend>
            {liveParts.map((part) => (
              <label key={part}>
                <input
                  type="checkbox"
                  checked={f.parts.includes(part)}
                  onChange={(e) =>
                    update((c) =>
                      setFoundry(c, {
                        parts: e.target.checked
                          ? [...foundryOf(c).parts, part]
                          : foundryOf(c).parts.filter((x: LivePart) => x !== part),
                      }),
                    )
                  }
                />
                {livePartLabels[part]}
              </label>
            ))}
            <label className="foundry-auto">
              <input
                type="checkbox"
                checked={!!f.auto}
                onChange={(e) => update((c) => setFoundry(c, { auto: e.target.checked }))}
              />
              Keep Foundry up to date as I edit
            </label>
          </fieldset>
          <div className="book-actions">
            <button
              className="button primary"
              disabled={!!busy || !online || sync?.busy}
              onClick={() => void syncNow(false)}
            >
              <RefreshCw size={15} /> {busy === 'sync' || sync?.busy ? 'Syncing…' : 'Sync now'}
            </button>
            <button
              className="button"
              disabled={!!busy || !online || sync?.busy}
              onClick={() => void syncNow(true)}
              title="Sends every document again, putting back anything changed in Foundry"
            >
              Send everything again
            </button>
            <span className="muted">
              {!online
                ? 'Open the world in Foundry, signed in as the GM, to sync.'
                : sync?.error
                  ? 'Last sync: ' + sync.error
                  : sync?.at
                    ? 'Synced at ' + clock(sync.at)
                    : 'Changes you make in Waypoint go over when you sync.'}
            </span>
          </div>
        </div>
      )}
      {pairing && online && (
        <FoundryDirector campaign={campaign} update={update} pairing={pairing} />
      )}
      {pending.length > 0 && (
        <section className="foundry-edits" aria-label="Edits made in Foundry">
          <h4>Changed in Foundry</h4>
          {pending.map((e) => (
            <div className="foundry-edit" key={e.id}>
              <strong>{e.name}</strong>
              <p>{htmlToMarkdown(e.html).slice(0, 400)}</p>
              <div className="book-actions">
                <button
                  className="button"
                  onClick={() => update((c) => resolveFoundryEdit(c, e.id, true))}
                >
                  <Check size={14} /> Use in Waypoint
                </button>
                <button
                  className="text-button"
                  onClick={() => update((c) => resolveFoundryEdit(c, e.id, false))}
                >
                  <X size={14} /> Keep Waypoint’s
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {f.pins.length > 0 && (
        <section className="foundry-edits" aria-label="Notes added in Foundry">
          <h4>Notes added in Foundry</h4>
          {f.pins.map((p) => (
            <div className="foundry-edit" key={p.id}>
              <strong>{p.text || 'A note without a name'}</strong>
              <p>
                On {(mem.maps || []).find((x) => x.id === p.map)?.title || 'a map'}. Pin it on
                Waypoint’s map too?
              </p>
              <div className="book-actions">
                <button className="button" disabled={!!busy} onClick={() => takePin(p, 'party')}>
                  <MapPin size={14} /> Pin for the party
                </button>
                <button className="text-button" disabled={!!busy} onClick={() => takePin(p, 'dm')}>
                  Pin for me only
                </button>
                <button className="text-button" disabled={!!busy} onClick={() => takePin(p, null)}>
                  <X size={14} /> Leave it in Foundry
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {pairing && online && (
        <section className="foundry-import" aria-label="Party from Foundry">
          {!heroes ? (
            <button
              className="text-button"
              disabled={!!busy}
              onClick={() =>
                run('party', async () => {
                  const [r] = await foundryDo(pairing.id, [{ type: 'characters' }]);
                  const list = foundryCharacters(r.characters);
                  setHeroes(list);
                  setPicked(list.filter((h) => h.assigned).map((h) => h.id));
                  return list.length ? '' : 'That world has no player characters yet.';
                })
              }
            >
              <Import size={14} /> Bring the party from Foundry
            </button>
          ) : (
            <fieldset>
              <legend>Player characters in Foundry</legend>
              {heroes.map((h) => (
                <label key={h.id}>
                  <input
                    type="checkbox"
                    checked={picked.includes(h.id)}
                    onChange={(ev) =>
                      setPicked((now) =>
                        ev.target.checked ? [...now, h.id] : now.filter((x) => x !== h.id),
                      )
                    }
                  />
                  {h.name}
                  <small>
                    {' · '}
                    {h.classes || 'level ' + h.level}
                    {h.player ? ' · ' + h.player : ''}
                    {h.assigned ? '' : ' · not a player’s own character'}
                    {partyNames.has(h.name.toLowerCase())
                      ? ' · in the party (updates the level)'
                      : ''}
                  </small>
                </label>
              ))}
              <div className="book-actions">
                <button
                  className="button"
                  disabled={!picked.length}
                  onClick={() => {
                    const chosenHeroes = heroes.filter((h) => picked.includes(h.id));
                    update((c) => importFoundryCharacters(c, chosenHeroes));
                    setHeroes(null);
                    setNote(
                      'Brought ' +
                        chosenHeroes.map((h) => h.name).join(', ') +
                        ' into the party roster.',
                    );
                  }}
                >
                  Add {picked.length || ''} to the party
                </button>
                <button className="text-button" onClick={() => setHeroes(null)}>
                  Cancel
                </button>
              </div>
            </fieldset>
          )}
        </section>
      )}
      {pairing && online && (
        <section className="foundry-import" aria-label="Journals from Foundry">
          {!entries ? (
            <button
              className="text-button"
              disabled={!!busy}
              onClick={() =>
                run('list', async () => {
                  const [r] = await foundryDo(pairing.id, [{ type: 'list' }]);
                  const list = (Array.isArray(r.entries) ? r.entries : []) as FoundryEntry[];
                  setEntries(list);
                  setChosen([]);
                  return list.length ? '' : 'That world has no journals of its own yet.';
                })
              }
            >
              <Import size={14} /> Bring Foundry journals into the wiki
            </button>
          ) : (
            <fieldset>
              <legend>Journals made in Foundry</legend>
              {entries.map((e) => (
                <label key={e.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(e.id)}
                    onChange={(ev) =>
                      setChosen((now) =>
                        ev.target.checked ? [...now, e.id] : now.filter((x) => x !== e.id),
                      )
                    }
                  />
                  {e.name}
                  <small>
                    {e.players ? ' · players can read it' : ' · GM only'}
                    {wikiIds.has('foundry-' + e.id)
                      ? ' · in the wiki (bringing it updates it)'
                      : ''}
                  </small>
                </label>
              ))}
              <div className="book-actions">
                <button
                  className="button"
                  disabled={!chosen.length}
                  onClick={() => {
                    const picked = entries.filter((e) => chosen.includes(e.id));
                    update((c) => importFoundryEntries(c, picked));
                    setEntries(null);
                    setNote(
                      'Brought ' +
                        picked.length +
                        ' into the wiki as Lore. Players’ journals are “Party knows”, the rest “DM only”.',
                    );
                  }}
                >
                  Bring {chosen.length || ''} into the wiki
                </button>
                <button className="text-button" onClick={() => setEntries(null)}>
                  Cancel
                </button>
              </div>
            </fieldset>
          )}
        </section>
      )}
      {note && (
        <p className="book-message" role="status">
          {note}
        </p>
      )}
    </section>
  );
}

// A button that shows a handout or a map to the players in Foundry; nothing when the campaign's world is not open.
// The Waypoint Director in the world (lib/foundry-module-table): whether the module has it, the map the GM is on in
// Foundry, and the session, started or ended from here or from the Director.
function FoundryDirector({
  campaign,
  update,
  pairing,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
  pairing: PairingStatus;
}) {
  const [busy, setBusy] = useState(''),
    [note, setNote] = useState('');
  const f = foundryOf(campaign),
    m = memoryOf(campaign);
  const version = pairing.hello?.module || '';
  const has =
    version && Number(version.split('.')[0]) * 100 + Number(version.split('.')[1] || 0) >= 101;
  const s = currentSessionOf(campaign);
  const started = !!s && f.session?.id === s.id;
  const viewing = f.viewing ? m.maps?.find((x) => x.id === f.viewing)?.title : '';
  const go =
    (what: string, commands: Record<string, unknown>[], after?: () => void) => async () => {
      setBusy(what);
      setNote('');
      try {
        await foundryDo(pairing.id, commands);
        after?.();
      } catch (e) {
        setNote(errorText(e, 'Foundry did not answer.'));
      } finally {
        setBusy('');
      }
    };
  if (!has)
    return (
      <p className="muted tiny foundry-director">
        Update Waypoint Bridge in Foundry (Add-on Modules, then Update) for the Waypoint Director:
        scene notes, clocks, fights with the copilot, sound and the session, for you alone. After
        that it updates itself whenever Waypoint does.
      </p>
    );
  return (
    <div className="foundry-director">
      <span className="muted">
        Waypoint Director is in {pairing.title || pairing.world}. Alt+W opens it there
        {viewing ? '; you are on ' + viewing : ''}.
      </span>
      <div className="book-actions">
        <button
          className="button"
          disabled={!!busy}
          onClick={go('open', [{ type: 'session', action: 'open' }])}
        >
          <Eye size={15} /> Open the Director
        </button>
        {s && !started && (
          <button
            className="button primary"
            disabled={!!busy}
            title="Starts the session's clock, break reminders and the table's record in Foundry"
            onClick={go('start', [{ type: 'session', action: 'start' }], () =>
              update((c) =>
                setFoundry(c, { session: { id: s.id, started: new Date().toISOString() } }),
              ),
            )}
          >
            <Send size={15} /> Start {s.title || 'the session'} in Foundry
          </button>
        )}
        {started && (
          <button
            className="button"
            disabled={!!busy}
            title="Ends it in Foundry; what happened at the table is added to the session's notes"
            onClick={go('end', [{ type: 'session', action: 'end' }])}
          >
            <Square size={15} /> End the session
          </button>
        )}
        {started && f.session?.started && (
          <span className="muted">Started at {clock(Date.parse(f.session.started))}</span>
        )}
      </div>
      {note && <p className="muted tiny">{note}</p>}
    </div>
  );
}

// In the Now bar: the map that goes with the scene the table is in, and whether Foundry switches to it when the scene
// changes. Until the DM picks one, the map whose name fits the scene's is used.
export function FoundrySceneMap({
  campaign,
  session,
  scene,
  update,
}: {
  campaign: Campaign;
  session: Session;
  scene: string;
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const maps = memoryOf(campaign).maps || [];
  const f = foundryOf(campaign);
  if (!pairing || !online || !f.parts.includes('maps') || !maps.length) return null;
  const picked = scene ? linkedMap(campaign, session.id, scene) : undefined;
  const guess = scene ? guessMap(maps, scene) : undefined;
  return (
    <span className="scene-foundry">
      {scene && (
        <select
          aria-label="Foundry map for this scene"
          title="The map Foundry shows for this scene"
          value={picked === undefined ? '*' : picked}
          onChange={(e) =>
            update((c) =>
              linkSceneMap(c, session.id, scene, e.target.value === '*' ? null : e.target.value),
            )
          }
        >
          <option value="*">{guess ? 'Map: ' + guess.title : 'Map: none by its name'}</option>
          <option value="">No map</option>
          {maps.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      )}
      <label title="When you move the table to a scene (Show players, here or in Paths), Foundry shows its map to every player. Reading or jumping around the notes never moves it.">
        <input
          type="checkbox"
          checked={!!f.follow}
          onChange={(e) => update((c) => setFoundry(c, { follow: e.target.checked }))}
        />{' '}
        Foundry follows
      </label>
      {f.follow && live.follow && (
        <small className="muted" role="status">
          {live.follow}
        </small>
      )}
    </span>
  );
}

// Above the session notes, while Foundry is open: whether the game is paused there, the map for the scene the table is
// in and whether Foundry follows the scene, and Foundry's own sounds, the ones the scene's notes name first.
export function FoundryNotesRow({
  campaign,
  session,
  scene,
  notes,
  update,
}: {
  campaign: Campaign;
  session: Session;
  scene: string;
  // The scene's notes, for its sounds.
  notes: string;
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const [busy, setBusy] = useState(false),
    [said, setSaid] = useState(''),
    [sounds, setSounds] = useState<FoundrySound[] | null>(null),
    [open, setOpen] = useState(false);
  // Foundry says whether it is paused when it connects; a Waypoint window opened since then asks.
  const unknown = !!pairing && online && live.paused[pairing.id] === undefined;
  useEffect(() => {
    if (unknown) void pauseFoundry(campaign).catch(() => {});
  }, [unknown, campaign]);
  if (!pairing || !online) return null;
  const paused = live.paused[pairing.id];
  const run = (fn: () => Promise<void>) => {
    setBusy(true);
    setSaid('');
    fn().then(
      () => setBusy(false),
      (e) => {
        setBusy(false);
        setSaid(errorText(e, 'Foundry did not answer.'));
      },
    );
  };
  const loadSounds = () =>
    run(async () => {
      const [r] = await foundryDo(pairing.id, [{ type: 'sounds' }]);
      setSounds(Array.isArray(r.sounds) ? (r.sounds as FoundrySound[]) : []);
    });
  const play = (snd: FoundrySound) =>
    run(async () => {
      const [r] = await foundryDo(pairing.id, [
        { type: 'playsound', playlist: snd.playlist, id: snd.id },
      ]);
      setSounds((all) =>
        (all || []).map((x) => (x.id === snd.id ? { ...x, playing: r.playing === true } : x)),
      );
      setSaid((r.playing ? 'Playing ' : 'Stopped ') + snd.name + ' in Foundry.');
    });
  const fits = (sounds || []).filter((x) => notes && soundFits(x.name, notes));
  const boards = (sounds || []).filter((x) => x.board && !fits.includes(x));
  const others = (sounds || []).filter((x) => !x.board && !fits.includes(x));
  const soundButton = (x: FoundrySound) => (
    <button
      key={x.playlist + x.id}
      className={'foundry-sound' + (x.playing ? ' playing' : '')}
      disabled={busy}
      title={(x.playing ? 'Stop ' : 'Play ') + x.name + ' (' + x.list + ') for everyone'}
      onClick={() => play(x)}
    >
      {x.playing ? <Square size={11} /> : <Play size={11} />} {x.name}
    </button>
  );
  return (
    <div className="foundry-notes-row" role="group" aria-label="Foundry">
      <small className="eyebrow">Foundry</small>
      {paused !== undefined && (
        <button
          className={'text-button foundry-pause' + (paused ? ' paused' : '')}
          disabled={busy}
          title={
            paused
              ? 'Players cannot move in Foundry until you unpause'
              : 'Pause the game in Foundry'
          }
          onClick={() =>
            run(async () => {
              await pauseFoundry(campaign, !paused);
            })
          }
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
          {paused ? 'Paused · Unpause' : 'Pause Foundry'}
        </button>
      )}
      <FoundrySceneMap campaign={campaign} session={session} scene={scene} update={update} />
      <button
        className="text-button"
        aria-expanded={open}
        disabled={busy && !open}
        title="Foundry's playlists: play a sound for everyone"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadSounds();
        }}
      >
        <Volume2 size={13} /> Sounds
      </button>
      {open && sounds && (
        <div className="foundry-sounds">
          {!sounds.length && <span className="muted tiny">Foundry has no playlists.</span>}
          {fits.length > 0 && (
            <span className="foundry-sound-group">
              <small>This scene</small>
              {fits.map(soundButton)}
            </span>
          )}
          {boards.length > 0 && (
            <details className="foundry-sound-group" open={!fits.length}>
              <summary>
                <small>Soundboards ({boards.length})</small>
              </summary>
              {boards.map(soundButton)}
            </details>
          )}
          {others.length > 0 && (
            <details className="foundry-sound-group">
              <summary>
                <small>Playlists ({others.length})</small>
              </summary>
              {others.map(soundButton)}
            </details>
          )}
        </div>
      )}
      {said && (
        <small className="muted" role="status">
          {said}
        </small>
      )}
    </div>
  );
}

export function FoundryShowButton({
  campaign,
  handout,
  page,
  map,
  label = 'Show in Foundry',
  name = '',
  disabled = '',
}: {
  campaign: Campaign;
  handout?: string;
  // A wiki page; only one the party knows can be shown.
  page?: string;
  map?: string;
  label?: string;
  // What it is called, for Foundry's word if a drag of it fails.
  name?: string;
  // Why it cannot be shown yet, if it cannot.
  disabled?: string;
}) {
  const { pairing, online } = useFoundryWorld(campaign);
  const [state, setState] = useState<{ busy: boolean; said: string }>({ busy: false, said: '' });
  if (!pairing || !online) return null;
  const part: LivePart = map ? 'maps' : page ? 'wiki' : 'handouts';
  if (!foundryOf(campaign).parts.includes(part)) return null;
  return (
    <span className="foundry-show">
      <button
        className="button"
        disabled={state.busy || !!disabled}
        title={
          disabled ||
          (map ? 'Makes this map the scene every player sees' : 'Opens this for every player') +
            '. Or drag it onto Foundry’s map.'
        }
        // Dropped on Foundry's map, the Waypoint Bridge module shows it as this button would.
        draggable={!disabled}
        onDragStart={(e) => {
          const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData(
            'text/plain',
            JSON.stringify({ type: 'WaypointShow', id, name: name || (map ? 'the map' : 'it') }),
          );
          void readyShowDrop(campaign, pairing.id, id, { handout, page, map }).catch(() => {});
        }}
        onClick={() => {
          setState({ busy: true, said: '' });
          showInFoundry(campaign, pairing.id, { handout, page, map }).then(
            () =>
              setState({ busy: false, said: map ? 'Players see this map.' : 'Shown to players.' }),
            (e) => setState({ busy: false, said: errorText(e, 'Foundry could not show it.') }),
          );
        }}
      >
        <Eye size={14} /> {state.busy ? 'Showing…' : label}
      </button>
      {state.said && (
        <small className="muted" role="status">
          {state.said}
        </small>
      )}
    </span>
  );
}

// Runs an encounter in Foundry's combat tracker and follows the fight there: whose turn, next, back, end.
export function FoundryFight({
  campaign,
  fight: fightId,
  title,
  where,
  creatures,
}: {
  campaign: Campaign;
  fight: string;
  title: string;
  // Where on its map the fight starts, so the DM looks there before the tokens land.
  where?: string;
  creatures: EncounterCreature[];
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const [busy, setBusy] = useState(false),
    [said, setSaid] = useState(''),
    // What the last step left to do: hidden tokens to show, or party members not on the fight's map.
    [hiddenOut, setHiddenOut] = useState(false),
    [away, setAway] = useState<string[]>([]);
  if (!pairing || !online) return null;
  const fight = live.combat[pairing.id];
  const names = (list: string[]) =>
    list.length < 2
      ? list.join('')
      : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  // Runs a step in Foundry; what it says when it is done (or why it failed) shows right under the buttons.
  const act = (fn: () => Promise<string | void>) => {
    setBusy(true);
    setSaid('');
    fn().then(
      (done) => {
        setBusy(false);
        setSaid(done || '');
      },
      (e) => {
        setBusy(false);
        setSaid(errorText(e, 'Foundry could not do that.'));
      },
    );
  };
  // Runs the fight, or with place only puts its tokens on the map for the DM to arrange; running it later uses them.
  const start = (place = false) =>
    act(async () => {
      // Synced creatures go over first, so the fight uses their newest stat blocks; the fight brings any it still needs.
      if (foundryOf(campaign).parts.includes('creatures')) await syncCampaign(campaign, pairing.id);
      const cmd = await fightCommand(campaign, fightId, creatures, loadBase);
      const [r] = await foundryDo(pairing.id, [place ? { ...cmd, start: false, place } : cmd]);
      const missing = Array.isArray(r.missing) ? (r.missing as string[]) : [];
      const placed = Number(r.placed) || 0,
        already = Number(r.already) || 0;
      const scene = String(r.scene || '') || 'the scene';
      const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
      const waiting = list(r.waiting),
        gone = place ? [] : list(r.away);
      setAway(gone);
      setHiddenOut(Number(r.unseen) > 0);
      return [
        placed
          ? placed +
            (place && r.hidden !== false ? ' hidden' : '') +
            ' token' +
            (placed === 1 ? ' is' : 's are') +
            ' on ' +
            scene +
            (place
              ? ', side by side where you were looking and clear of other tokens. They are selected in Foundry: drag them where they stand, then Reveal them when the party sees them.'
              : ', hidden, beside where you were looking.')
          : place && already
            ? 'Their tokens are already on ' + scene + '.'
            : '',
        place && (placed || already) ? 'Run in Foundry uses them when the fight starts.' : '',
        !place && waiting.length
          ? 'Round 1 starts when everyone has rolled initiative (waiting for ' +
            names(waiting) +
            '), or press Begin.'
          : '',
        gone.length
          ? names(gone) +
            (gone.length === 1 ? ' has' : ' have') +
            ' no token on ' +
            scene +
            ', so ' +
            (gone.length === 1 ? 'is' : 'are') +
            ' not in the fight yet: add them' +
            (waiting.length ? '' : ', or press Begin to start without them') +
            '.'
          : '',
        missing.length
          ? 'No actor in Foundry for ' + missing.join(', ') + ', so they have no stat block.'
          : '',
      ]
        .filter(Boolean)
        .join(' ');
    });
  const reveal = () =>
    act(async () => {
      const [r] = await foundryDo(pairing.id, [{ type: 'reveal', fight: fightId }]);
      setHiddenOut(false);
      const n = Number(r.shown) || 0;
      return n
        ? n +
            ' token' +
            (n === 1 ? '' : 's') +
            ' revealed: the players see ' +
            (n === 1 ? 'it' : 'them') +
            ' now.'
        : 'Nothing of this fight is hidden in Foundry.';
    });
  const addParty = () =>
    act(async () => {
      const [r] = await foundryDo(pairing.id, [{ type: 'party' }]);
      setAway([]);
      const added = Array.isArray(r.added) ? r.added.map(String) : [];
      return added.length
        ? names(added) +
            ' joined the fight on ' +
            String(r.scene || 'the map') +
            ', next to where you were looking; drag them where they stand. They roll their own initiative.'
        : 'The whole party is on the map already.';
    });
  const turn = (action: string) =>
    act(() =>
      foundryDo(pairing.id, [{ type: 'turn', action }]).then(([r]) => {
        if (action !== 'end') return '';
        setHiddenOut(false);
        setAway([]);
        return r?.xp
          ? 'The fight is over. Foundry opened "' +
              String(r.xp) +
              '" for giving out XP: give it there, or close it if your table levels by milestone.'
          : 'The fight is over.';
      }),
    );
  const followUps = (
    <>
      {hiddenOut && (
        <button className="button" disabled={busy} onClick={reveal}>
          <Eye size={15} /> Reveal them
        </button>
      )}
      {away.length > 0 && (
        <button className="button" disabled={busy} onClick={addParty}>
          <UserPlus size={15} /> Add {names(away)}
        </button>
      )}
    </>
  );
  const message = (
    <p className={'fight-said' + (said ? '' : ' empty')} role="status">
      {said}
    </p>
  );
  return (
    <section className="paper foundry-fight" aria-label={'Foundry fight: ' + title}>
      {fight?.active ? (
        <>
          <div className="foundry-fight-head">
            <strong>
              <Swords size={15} /> {title} in Foundry · round {fight.round || 0}
            </strong>
            <button
              className="icon-button"
              disabled={busy}
              aria-label="Previous turn"
              onClick={() => turn('previous')}
            >
              <SkipBack size={15} />
            </button>
            <button
              className="button"
              disabled={busy}
              onClick={() => turn(fight.started ? 'next' : 'start')}
            >
              <SkipForward size={15} /> {fight.started ? 'Next turn' : 'Begin'}
            </button>
            <button className="text-button" disabled={busy} onClick={() => turn('end')}>
              <Square size={13} /> End the fight
            </button>
            {followUps}
          </div>
          {message}
          <ol className="foundry-turns">
            {fight.combatants.map((c) => (
              <li
                key={c.id}
                className={(c.current ? 'current ' : '') + (c.defeated ? 'defeated' : '')}
                aria-current={c.current ? 'true' : undefined}
              >
                <span>{c.initiative ?? '–'}</span>
                <strong>{c.name}</strong>
                <small>
                  {c.player ? 'player' : c.hidden ? 'hidden from players' : ''}
                  {c.hp ? ' · ' + c.hp.value + '/' + c.hp.max + ' hp' : ''}
                </small>
                {c.hp && c.hp.max > 0 && (
                  <meter
                    className="foundry-hp"
                    min={0}
                    max={c.hp.max}
                    low={c.hp.max / 4}
                    high={c.hp.max / 2}
                    optimum={c.hp.max}
                    value={Math.max(0, c.hp.value)}
                    aria-label={c.name + ' hit points'}
                  />
                )}
                {(c.conditions || []).some((x) => typeof x === 'string') && (
                  <span className="foundry-conditions">
                    {(c.conditions || [])
                      .filter((x) => typeof x === 'string')
                      .map((x) => (
                        <span key={x} className="foundry-condition">
                          {x}
                        </span>
                      ))}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <strong className="fight-name">
            <Swords size={15} aria-hidden="true" /> Run {title} in Foundry
          </strong>
          <p className="fight-where">
            <MapPin size={15} aria-hidden="true" />
            <span>
              <strong>Look there first.</strong> In Foundry, move your view to{' '}
              {where || 'the spot where this fight starts'}. The tokens land where you are looking.
            </span>
          </p>
          <div className="book-actions">
            <button
              className="button"
              disabled={busy || !creatures.length}
              onClick={() => start(true)}
            >
              <MapPin size={15} /> Tokens to the map
            </button>
            <button className="button" disabled={busy || !creatures.length} onClick={() => start()}>
              <Swords size={15} /> {busy ? 'Setting up…' : 'Run in Foundry'}
            </button>
            {followUps}
          </div>
          {message}
          <p className="muted tiny">
            Tokens to the map puts {title}’s creatures out hidden, side by side, for you to drag
            into place and reveal. Run in Foundry starts the fight with them (or puts them out if
            you haven’t) and the party’s tokens on that map; round 1 starts once everyone has
            rolled. Or drag one creature’s name onto the Foundry map.
          </p>
        </>
      )}
    </section>
  );
}

// The dice tray's roll in Foundry: to the GM only, or for everyone to see. The choice stays while Waypoint is open, and
// is to the GM only again after a restart.
let rollsShown = false;
const showRolls = (on: boolean) => (rollsShown = on);
export function FoundryRoll({ campaign, spec }: { campaign: Campaign; spec: DiceSpec }) {
  const { pairing, online } = useFoundryWorld(campaign);
  const [open, setOpen] = useState(rollsShown),
    [said, setSaid] = useState('');
  if (!pairing || !online) return null;
  const formula = foundryFormula(spec);
  const roll = (open: boolean) => {
    setSaid('Rolling ' + formula + ' in Foundry…');
    foundryDo(pairing.id, [{ type: 'roll', formula, flavor: 'Waypoint', public: open }]).then(
      ([r]) => setSaid('Foundry rolled ' + r.total + ' (' + formula + ').'),
      (e) => setSaid(errorText(e, 'Foundry could not roll that.')),
    );
  };
  return (
    <div className="foundry-roll">
      <button type="button" className="button" onClick={() => roll(open)}>
        <Dices size={15} /> Roll {formula} in Foundry
      </button>
      <label>
        <input
          type="checkbox"
          checked={open}
          onChange={(e) => setOpen(showRolls(e.target.checked))}
        />
        Players see it
      </label>
      {said && (
        <small className="muted" role="status">
          {said}
        </small>
      )}
    </div>
  );
}

// Foundry's chat and rolls in this session's table log, and a line to say in Foundry's chat.
export function FoundryTableLog({ campaign, session }: { campaign: Campaign; session: Session }) {
  const { pairing, online } = useFoundryWorld(campaign);
  const [text, setText] = useState(''),
    [whisper, setWhisper] = useState(false),
    [said, setSaid] = useState('');
  const log = foundryOf(campaign).log.filter((l) => l.sessionId === session.id);
  if (!pairing && !log.length) return null;
  return (
    <section className="paper foundry-log" aria-label="From Foundry">
      <div className="section-title">
        <h3>From Foundry</h3>
        <small className="muted">
          {online ? (pairing!.title || pairing!.world) + ' is open' : 'The world is not open'}
        </small>
      </div>
      {log.length ? (
        <ol className="foundry-lines">
          {log.slice(-60).map((l) => (
            <li key={l.id}>
              <small>
                {new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </small>
              <strong>{l.who}</strong>
              <span>
                {l.text}
                {l.roll && <b className="foundry-roll-line"> {l.roll}</b>}
                {l.whisper && <em> (whisper)</em>}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">Chat and rolls from Foundry this session show here.</p>
      )}
      {pairing && online && (
        <form
          className="foundry-say"
          onSubmit={(e) => {
            e.preventDefault();
            const line = text.trim();
            if (!line) return;
            setSaid('');
            foundryDo(pairing.id, [{ type: 'chat', text: line.slice(0, 2000), whisper }]).then(
              () => {
                setText('');
                setSaid(whisper ? 'Whispered to the GM.' : 'Said in Foundry.');
              },
              (err) => setSaid(errorText(err, 'Foundry did not take it.')),
            );
          }}
        >
          <label>
            Say in Foundry chat
            <input
              value={text}
              maxLength={2000}
              placeholder="The bell tolls seven times…"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <label className="foundry-whisper">
            <input
              type="checkbox"
              checked={whisper}
              onChange={(e) => setWhisper(e.target.checked)}
            />
            GM only
          </label>
          <button className="button" type="submit" disabled={!text.trim()}>
            <Send size={14} /> Send
          </button>
          {said && (
            <small className="muted" role="status">
              {said}
            </small>
          )}
        </form>
      )}
    </section>
  );
}
