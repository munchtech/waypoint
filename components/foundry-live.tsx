'use client';
// The Foundry live link in the window: the panel that sets it up and syncs (Share & export → Foundry VTT, and the dialog
// the sidebar's Foundry button opens), the buttons that show things or run a fight in Foundry, Foundry's chat in the
// table log, and the keeper that turns what comes back from Foundry into campaign changes.
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  Check,
  Copy,
  Dices,
  Eye,
  FileDown,
  Import,
  MapPin,
  PlugZap,
  RefreshCw,
  Send,
  SkipBack,
  SkipForward,
  Square,
  Swords,
  Unplug,
  X,
} from 'lucide-react';
import type { Campaign, Session } from '../lib/campaign';
import type { DiceSpec } from '../lib/dice';
import type { EncounterCreature } from '../lib/combat';
import { memoryOf, type FoundryPin } from '../lib/memory';
import { htmlToMarkdown } from '../lib/foundry-html';
import {
  addFoundryEdit,
  addFoundryLog,
  addFoundryPin,
  foundryCharacters,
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
  onFoundryEvents,
  pairingFor,
  refreshFoundry,
  showInFoundry,
  syncCampaign,
  useFoundryLive,
} from '../lib/foundry-live';
import { isDesktop } from '../lib/transport';
import { loadBase } from './creature-stats';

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
        }
      }),
    [setCampaigns],
  );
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
export function FoundryStatusButton({
  campaign,
  onOpen,
}: {
  campaign: Campaign;
  onOpen: () => void;
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const s = live.status;
  if (!isDesktop() || !s || (!s.on && !s.pairings.length)) return null;
  const sync = pairing ? live.sync[pairing.id] : undefined;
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
            : pairing.title || pairing.world
        : (pairing.title || pairing.world) + ' is closed';
  return (
    <button
      className={
        'navitem foundry-status' + (online ? ' online' : '') + (sync?.error ? ' problem' : '')
      }
      aria-label={'Foundry VTT: ' + label}
      title={sync?.error || 'Foundry VTT live link'}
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
  if (!isDesktop())
    return (
      <section className="campaign-book-panel foundry-live" aria-label="Foundry live link">
        <h4>Live link</h4>
        <p className="muted">
          The live link to Foundry works in the Waypoint desktop app. Use the file export below.
        </p>
      </section>
    );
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
                        ? 'Saved ' + r.path + '. Unzip it into that Foundry’s Data/modules folder.'
                        : '';
                    })
                  }
                >
                  <FileDown size={13} /> Save the module as a zip
                </button>{' '}
                and add it to that server’s modules. Play in a browser on this computer, so the
                module can reach Waypoint.
              </small>
            </li>
            <li>Open your world, and in Manage Modules turn on “Waypoint Bridge”.</li>
            <li>
              {s.code ? (
                <>
                  In Foundry, as the GM: Game Settings → Configure Settings → Waypoint Bridge, tick
                  “Pair with Waypoint”, save, and type this code:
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
                  setPicked(list.map((h) => h.id));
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
export function FoundryShowButton({
  campaign,
  handout,
  page,
  map,
  label = 'Show in Foundry',
  disabled = '',
}: {
  campaign: Campaign;
  handout?: string;
  // A wiki page; only one the party knows can be shown.
  page?: string;
  map?: string;
  label?: string;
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
          (map ? 'Makes this map the scene every player sees' : 'Opens this for every player')
        }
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
  creatures,
}: {
  campaign: Campaign;
  fight: string;
  title: string;
  creatures: EncounterCreature[];
}) {
  const { live, pairing, online } = useFoundryWorld(campaign);
  const [busy, setBusy] = useState(false),
    [said, setSaid] = useState('');
  if (!pairing || !online) return null;
  const fight = live.combat[pairing.id];
  // Runs a step in Foundry; what it says when it is done (or why it failed) shows under the fight.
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
  const start = () =>
    act(async () => {
      // Synced creatures go over first, so the fight uses their newest stat blocks; the fight brings any it still needs.
      if (foundryOf(campaign).parts.includes('creatures')) await syncCampaign(campaign, pairing.id);
      const [r] = await foundryDo(pairing.id, [
        await fightCommand(campaign, fightId, creatures, loadBase),
      ]);
      const missing = Array.isArray(r.missing) ? (r.missing as string[]) : [];
      const placed = Number(r.placed) || 0;
      return [
        placed
          ? placed +
            ' hidden token' +
            (placed === 1 ? '' : 's') +
            ' placed on ' +
            (String(r.scene || '') || 'the scene') +
            '. Reveal them in Foundry when the party sees them.'
          : '',
        missing.length
          ? 'No actor in Foundry for ' + missing.join(', ') + ', so they have no stat block.'
          : '',
      ]
        .filter(Boolean)
        .join(' ');
    });
  const turn = (action: string) =>
    act(() => foundryDo(pairing.id, [{ type: 'turn', action }]).then(() => ''));
  return (
    <section className="paper foundry-fight" aria-label={'Foundry fight: ' + title}>
      {fight?.active ? (
        <>
          <div className="foundry-fight-head">
            <strong>
              <Swords size={15} /> In Foundry · round {fight.round || 0}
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
          </div>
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
        <div className="book-actions">
          <button className="button" disabled={busy || !creatures.length} onClick={start}>
            <Swords size={15} /> {busy ? 'Setting up…' : 'Run in Foundry'}
          </button>
          <span className="muted">
            Puts {title}’s creatures on the scene you are viewing as hidden tokens with their stat
            blocks, rolls their initiative and adds the party’s tokens there.
          </span>
        </div>
      )}
      {said && (
        <p className="muted tiny" role="status">
          {said}
        </p>
      )}
    </section>
  );
}

// The dice tray's roll in Foundry: to the GM only, or for everyone to see.
export function FoundryRoll({ campaign, spec }: { campaign: Campaign; spec: DiceSpec }) {
  const { pairing, online } = useFoundryWorld(campaign);
  const [open, setOpen] = useState(false),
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
        <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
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
