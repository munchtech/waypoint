import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Circle, ImagePlus } from 'lucide-react';
import SceneMapSelect from '../components/scene-map-select';
import { readTokenFiles } from '../components/token-art';
import { dayWords } from '../lib/backup';
import type { Campaign, Session } from '../lib/campaign';
import { isAbout } from '../lib/conflicts';
import { memoryOf } from '../lib/memory';
import { count } from '../lib/plural';
import {
  giveStats,
  libraryNames,
  neededAgain,
  notNeeded,
  readyFor,
  statChoices,
  takeStats,
  withoutMap,
  type Lack,
} from '../lib/ready';
import { withArt, words } from '../lib/token-art';
import { appFetch } from '../lib/transport';
import { useDeskContext } from './use-desk';

type Kind = 'maps' | 'stats' | 'pictures' | 'clashes' | 'backup';

// The library creatures tonight's fights use that this computer's library doesn't have.
function useUnknown(names: readonly string[]) {
  const asked = names.join('|'),
    [found, setFound] = useState({ asked: '', unknown: new Set<string>() });
  useEffect(() => {
    if (!asked) return;
    let live = true;
    void (async () => {
      const r = await appFetch('/api/rules/creatures', {
        method: 'POST',
        body: JSON.stringify({ names: asked.split('|') }),
      });
      if (!r.ok || !live) return;
      const { known } = (await r.json()) as { known: string[] };
      setFound({ asked, unknown: new Set(asked.split('|').filter((n) => !known.includes(n))) });
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [asked]);
  return found.asked === asked ? found.unknown : undefined;
}
function useReady(campaign: Campaign, session: Session) {
  const unknown = useUnknown(libraryNames(campaign, session.id));
  return useMemo(() => readyFor(campaign, session, unknown), [campaign, session, unknown]);
}
const places = (w: Lack) =>
  w.where.length > 3
    ? w.where.slice(0, 2).join(', ') + ' and ' + (w.where.length - 2) + ' more'
    : w.where.join(', ');

// "Are we ready?", at the top of Prep: what the session still needs, each with how it stands, and what is missing put
// right in place. Maps for its scenes, a stat block and a picture for whoever is in it, what may clash, and the backup.
export default function ReadyPanel() {
  const {
      campaign,
      session,
      update,
      offerUndo,
      setNotice,
      setError,
      setModal,
      setView,
      clashes,
      openClashes,
      backup,
    } = useDeskContext(),
    [open, setOpen] = useState<Kind | ''>(''),
    region = useRef<HTMLElement>(null),
    several = useRef<HTMLInputElement>(null),
    // The row just dealt with, until the list is drawn without it.
    done = useRef(-1),
    ready = useReady(campaign, session),
    choices = open === 'stats' ? statChoices(campaign) : null,
    hasMaps = !!memoryOf(campaign).maps?.length,
    bare = withoutMap(ready.maps).length,
    here = clashes.standing.filter((x) => isAbout(x, session.id)).length,
    { status } = backup;
  // What was pressed goes away once it is done: the next one takes the keyboard's place, or the heading it was under.
  useEffect(() => {
    const n = done.current;
    done.current = -1;
    if (n < 0 || (document.activeElement && document.activeElement !== document.body)) return;
    const left = region.current?.querySelectorAll('.ready-list > li'),
      next = left?.[Math.min(n, left.length - 1)];
    (
      next?.querySelector<HTMLElement>('select, input, button') ||
      region.current?.querySelector<HTMLElement>('[aria-expanded="true"]')
    )?.focus();
  }, [ready]);
  if (!ready.maps.length && !ready.people) return null;
  function moveOn() {
    const at = document.activeElement?.closest('li'),
      rows = [...(region.current?.querySelectorAll('.ready-list > li') || [])];
    done.current = Math.max(at ? rows.indexOf(at) : 0, 0);
  }
  function skip(kind: 'stats' | 'picture', names: string[]) {
    update((c) => notNeeded(c, kind, names));
    moveOn();
    offerUndo(
      (names.length === 1
        ? names[0] + ' needs'
        : count(names.length, 'of them', 'of them') + ' need') +
        (kind === 'stats' ? ' no stat block.' : ' no picture.'),
      { back: () => update((c) => neededAgain(c, kind, names)) },
    );
  }
  function give(who: Lack, block: string) {
    const before = campaign,
      { id } = session;
    update((c) => giveStats(c, id, who, block));
    moveOn();
    offerUndo(who.name + ' uses the ' + block + ' stat block.', {
      back: () => update((c) => takeStats(c, before, id, who, block)),
    });
  }
  async function addPictures(files: File[], name?: string) {
    const { add, bad } = await readTokenFiles(files, name),
      had = memoryOf(campaign).tokens;
    if (bad.length) setError('Not added: ' + bad.join('; ') + '.');
    if (!add.length) return;
    update((c) => {
      const m = memoryOf(c);
      return { ...c, memory: { ...m, tokens: withArt(m.tokens || [], add) } };
    });
    moveOn();
    offerUndo(
      add.length === 1 ? add[0].name + ' has a picture.' : count(add.length, 'picture') + ' added.',
      {
        back: () =>
          update((c) => {
            const m = memoryOf(c),
              same = (n: string) => add.some((a) => words(a.name) === words(n));
            return {
              ...c,
              memory: {
                ...m,
                tokens: (m.tokens || []).flatMap((t) => {
                  if (!same(t.name)) return [t];
                  const old = had?.find((x) => words(x.name) === words(t.name));
                  return old ? [old] : [];
                }),
              },
            };
          }),
      },
    );
  }
  const none = (n: number) => (n === 1 ? '1 has none' : n + ' have none');
  const parts: { kind: Kind; name: string; says: string; ok: boolean; go?: () => void }[] = [
    ...(ready.maps.length
      ? [
          {
            kind: 'maps' as const,
            name: 'Maps',
            says: !bare
              ? 'Every scene is set'
              : bare === ready.maps.length
                ? 'No scene has one'
                : bare + ' of ' + ready.maps.length + (bare === 1 ? ' has none' : ' have none'),
            ok: !bare,
          },
        ]
      : []),
    ...(ready.people
      ? [
          {
            kind: 'stats' as const,
            name: 'Stat blocks',
            says: ready.stats.length ? none(ready.stats.length) : 'Everyone is set',
            ok: !ready.stats.length,
          },
          {
            kind: 'pictures' as const,
            name: 'Token pictures',
            says: ready.pictures.length ? none(ready.pictures.length) : 'Everyone is set',
            ok: !ready.pictures.length,
          },
        ]
      : []),
    {
      kind: 'clashes' as const,
      name: 'May clash',
      says: here
        ? here + ' in this session'
        : clashes.standing.length
          ? 'Only later on'
          : 'Nothing',
      ok: !here,
      go: () => openClashes(true),
    },
    ...(status
      ? [
          {
            kind: 'backup' as const,
            name: 'Backup',
            says: status.failed
              ? 'Not working'
              : !status.folder
                ? 'Not set up yet'
                : status.last
                  ? 'Last one ' + dayWords(status.last)
                  : 'On',
            ok: !!status.folder && !status.failed,
            go: () => setModal('data'),
          },
        ]
      : []),
  ];
  const all = parts.every((p) => p.ok),
    row = (who: Lack, children: ReactNode) => (
      <li key={who.name}>
        <span>
          <strong>{who.name}</strong>
          <small>{places(who)}</small>
        </span>
        <span className="ready-does">{children}</span>
      </li>
    );
  return (
    <section className="ready no-print" ref={region} aria-labelledby="ready-title">
      <h2 id="ready-title">{all ? 'Ready to play' : 'Are we ready?'}</h2>
      <ul className="ready-parts">
        {parts.map((p) => (
          <li key={p.kind}>
            <button
              type="button"
              className={p.ok ? 'ok' : ''}
              // Nothing standing is nothing to open.
              disabled={p.kind === 'clashes' && !clashes.standing.length}
              aria-expanded={p.go ? undefined : open === p.kind}
              aria-haspopup={p.go ? 'dialog' : undefined}
              onClick={p.go || (() => setOpen(open === p.kind ? '' : p.kind))}
            >
              {p.ok ? <Check size={15} aria-hidden /> : <Circle size={13} aria-hidden />}
              <span>
                <strong>{p.name}</strong>
                <small>{p.says}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open === 'maps' && (
        <div className="ready-open">
          <p>
            {hasMaps
              ? 'A scene shows the map whose name fits it, on the Play screen and in Foundry. Pick another here, or say it needs none.'
              : 'There are no maps in this campaign yet. Add one, and the scene it is named for shows it on the Play screen and in Foundry.'}
          </p>
          <ul className="ready-list">
            {ready.maps.map((s) => (
              <li key={s.scene} className={s.needed && !s.map ? 'lacks' : ''}>
                <span>
                  <strong>{s.scene}</strong>
                  {s.guessed && s.map && <small>Found by its name</small>}
                </span>
                <span className="ready-does">
                  <SceneMapSelect
                    campaign={campaign}
                    sessionId={session.id}
                    scene={s.scene}
                    label={'Map for ' + s.scene}
                    update={update}
                  />
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className="text-button" onClick={() => setView('Maps')}>
            Add or change maps
          </button>
        </div>
      )}
      {choices && (
        <div className="ready-open">
          <p>
            {ready.stats.length
              ? 'If a fight breaks out, these have no numbers. Everyday people come from the rules library.'
              : 'Everyone in this session has a stat block, or needs none.'}
          </p>
          <ul className="ready-list">
            {ready.stats.map((who) =>
              row(
                who,
                <>
                  <select
                    aria-label={'Stat block for ' + who.name}
                    value=""
                    onChange={(e) => give(who, e.target.value)}
                  >
                    <option value="">Use a stat block…</option>
                    <optgroup label="Everyday people">
                      {choices.everyday.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name} (CR {b.cr})
                        </option>
                      ))}
                    </optgroup>
                    {choices.own.length > 0 && (
                      <optgroup label="This campaign’s">
                        {choices.own.map((b) => (
                          <option key={b.name} value={b.name}>
                            {b.name + (b.cr ? ' (CR ' + b.cr + ')' : '')}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={who.name + ' needs no stat block'}
                    onClick={() => skip('stats', [who.name])}
                  >
                    Not needed
                  </button>
                </>,
              ),
            )}
          </ul>
        </div>
      )}
      {open === 'pictures' && (
        <div className="ready-open">
          <p>
            {ready.pictures.length
              ? 'A picture is their token in Foundry and their face on the Play screen. One for a kind, such as Hushman, covers them all.'
              : 'Everyone in this session has a picture, or needs none.'}
          </p>
          <ul className="ready-list">
            {ready.pictures.map((who) =>
              row(
                who,
                <>
                  <label className="button small">
                    <ImagePlus size={13} aria-hidden /> Add a picture
                    <input
                      type="file"
                      className="ready-file"
                      accept="image/png,image/webp,image/jpeg"
                      aria-label={'Picture for ' + who.name}
                      onChange={(e) => {
                        const files = [...(e.target.files || [])];
                        e.target.value = '';
                        if (files.length) void addPictures(files, who.name);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={who.name + ' needs no picture'}
                    onClick={() => skip('picture', [who.name])}
                  >
                    Not needed
                  </button>
                </>,
              ),
            )}
          </ul>
          {ready.pictures.length > 1 && (
            <p className="ready-more">
              <button
                type="button"
                className="text-button"
                title="Name each file for who it shows, such as Tobias Quill.png"
                onClick={() => several.current?.click()}
              >
                Add several at once
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  skip(
                    'picture',
                    ready.pictures.map((w) => w.name),
                  )
                }
              >
                None of these need one
              </button>
              <input
                ref={several}
                type="file"
                hidden
                multiple
                accept="image/png,image/webp,image/jpeg"
                aria-label="Pictures to add"
                onChange={(e) => {
                  const files = [...(e.target.files || [])];
                  e.target.value = '';
                  if (!files.length) return;
                  setNotice('Adding ' + count(files.length, 'picture') + '…');
                  void addPictures(files);
                }}
              />
            </p>
          )}
        </div>
      )}
    </section>
  );
}
