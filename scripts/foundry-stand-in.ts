// A stand-in for the parts of Foundry 13 the Waypoint Bridge module uses: documents with embedded pages, notes,
// tokens and regions, settings, keybindings, hooks, chat, rolls, the combat tracker, playlists and one-off sounds, world
// time, the file picker and the pairing and confirm dialogs. With generation 14, scenes keep their image on embedded
// levels and tokens have a level, as in Foundry 14. `upload` and `fetch` stand in for the file picker's answer and the
// page's fetch. The canvas is a global in Foundry, so `setCanvas` sets globalThis.canvas (and null removes it).
// The unit tests (scripts/test-playbook.ts) and the UI harness (scripts/ui-foundry-live.cjs, through its build in
// .sites-runtime/ui-harness) run the real module script in it.
/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from 'node:assert/strict';

export class Docs<T> extends Map<string, T> {
  get contents() {
    return [...this.values()];
  }
}

export function mockWorld(
  origin: string,
  opts: { generation?: number; upload?: (path: string) => unknown; fetch?: typeof fetch } = {},
) {
  const gen = opts.generation ?? 13;
  const hooks: Record<string, ((...a: any[]) => unknown)[]> = {};
  const Hooks = {
    on: (n: string, fn: (...a: any[]) => unknown) => void (hooks[n] = hooks[n] || []).push(fn),
    once: (n: string, fn: (...a: any[]) => unknown) => {
      const once = (...a: any[]) => {
        hooks[n] = hooks[n].filter((f) => f !== once);
        return fn(...a);
      };
      Hooks.on(n, once);
    },
    // Like Foundry, a handler that returns false stops the rest, and the call returns false.
    call: (n: string, ...a: any[]) => {
      for (const fn of [...(hooks[n] || [])]) if (fn(...a) === false) return false;
      return true;
    },
  };
  const notes: [string, string][] = [],
    shown: string[] = [],
    activated: string[] = [],
    uploads: { path: string; size: number; type: string }[] = [],
    messages: { msg: any; options: any }[] = [],
    played: { src: string; volume: number; loop: boolean; everyone: boolean }[] = [],
    preloads: { id: string; everyone: boolean }[] = [],
    confirms: { title: string; content: string }[] = [];
  const keybindings = new Map<string, any>();
  let answer = true;
  const merge = (to: any, from: any) => {
    for (const [k, v] of Object.entries(from)) {
      if (
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        to[k] &&
        typeof to[k] === 'object' &&
        !(to[k] instanceof Map)
      )
        merge(to[k], v);
      else to[k] = structuredClone(v);
    }
    return to;
  };
  const nested: Record<string, [string, string][]> = {
    JournalEntry: [['pages', 'JournalEntryPage']],
    RollTable: [['results', 'TableResult']],
    Scene: [
      ['notes', 'Note'],
      ['drawings', 'Drawing'],
      ['tokens', 'Token'],
      ['regions', 'Region'],
      ['walls', 'Wall'],
      ['lights', 'AmbientLight'],
      ...(gen >= 14 ? [['levels', 'Level'] as [string, string]] : []),
    ],
    Actor: [['items', 'Item']],
  };
  let made = 0;
  // A token's own copy of its actor (dnd5e NPC tokens are unlinked), so each has its own hit points and conditions.
  const synthetic = (base: any) => ({
    id: base.id,
    name: base.name,
    hasPlayerOwner: !!base.hasPlayerOwner,
    system: structuredClone(base.system || {}),
    statuses: new Set<string>(),
  });
  const store: Record<string, Docs<any>> = {
    Folder: new Docs(),
    JournalEntry: new Docs(),
    RollTable: new Docs(),
    Actor: new Docs(),
    Scene: new Docs(),
  };
  const make = (type: string, data: any) => {
    const doc: any = { ...structuredClone(data), id: data._id };
    const n = nested[type];
    if (n) {
      const lists: Record<string, Docs<any>> = {};
      const child = (sub: string, e: any) => {
        const c: any = { ...structuredClone(e), id: e._id, parent: doc };
        if (sub === 'Token') c.actor = synthetic(store.Actor.get(e.actorId) || {});
        c.update = async (change: any, o: any) => {
          merge(c, change);
          Hooks.call('update' + sub, c, change, o || {}, 'gm1');
        };
        return c;
      };
      for (const [field, sub] of n) {
        const list = new Docs<any>();
        for (const e of data[field] || []) {
          const id = e._id || 'tok' + String(++made).padStart(13, '0');
          list.set(id, child(sub, { ...e, _id: id }));
        }
        doc[field] = list;
        lists[sub] = list;
      }
      const listOf = (t: string) => {
        assert.ok(lists[t], type + ' has no ' + t);
        return lists[t];
      };
      doc.createEmbeddedDocuments = async (t: string, add: any[], o: any) => {
        const list = listOf(t);
        // Foundry makes the ids of tokens, walls and lights; Waypoint's other embedded documents keep their own.
        if (!['Token', 'Wall', 'AmbientLight'].includes(t))
          assert.ok(o?.keepId, 'embedded ids kept');
        const out = [];
        for (const e of add) {
          const id = e._id || 'tok' + String(++made).padStart(13, '0');
          if (list.has(id)) throw Error('Duplicate ' + id);
          const c = child(t, { ...e, _id: id });
          list.set(id, c);
          out.push(c);
          Hooks.call('create' + t, c, o || {}, 'gm1');
        }
        return out;
      };
      doc.updateEmbeddedDocuments = async (t: string, change: any[], o: any) => {
        const list = listOf(t);
        for (const e of change) {
          const old = list.get(e._id);
          if (!old) throw Error('No ' + e._id);
          merge(old, e);
          Hooks.call('update' + t, old, e, o || {}, 'gm1');
        }
      };
      doc.deleteEmbeddedDocuments = async (t: string, ids: string[]) => {
        const list = listOf(t);
        for (const id of ids) list.delete(id);
      };
    }
    doc.update = async (change: any) => {
      if ((n || []).some(([field]) => field in change))
        throw Error('Embedded documents in an update');
      merge(doc, change);
      return doc;
    };
    if (type === 'Scene') {
      if (gen >= 14) {
        assert.ok(!('background' in data), 'Foundry 14 keeps the image on a level');
        const first = data.initialLevel;
        Object.defineProperty(doc, 'initialLevel', {
          get: () => doc.levels.get(first) || doc.levels.contents[0],
        });
      }
      doc.activate = async () => void activated.push(doc.id);
      doc.view = async () => {};
      Object.defineProperty(doc, 'dimensions', {
        get: () => ({
          sceneX: 0,
          sceneY: 0,
          sceneWidth: doc.width || 1000,
          sceneHeight: doc.height || 1000,
        }),
      });
    }
    if (type === 'Actor') {
      doc.statuses = new Set<string>();
      doc.getTokenDocument = async (t: any) => ({
        toObject: () => ({
          ...structuredClone(doc.prototypeToken || {}),
          ...structuredClone(t),
          actorId: doc.id,
        }),
      });
    }
    return doc;
  };
  const documentClass = (type: string) => ({
    createDocuments: async (list: any[], o: any) => {
      assert.ok(o?.keepId, 'ids kept');
      for (const d of list) {
        if (store[type].has(d._id)) throw Error('Duplicate ' + d._id);
        if (d.folder && !store.Folder.has(d.folder)) throw Error('No folder ' + d.folder);
        store[type].set(d._id, make(type, d));
      }
      return list;
    },
    updateDocuments: async (list: any[]) => {
      for (const d of list) {
        const doc = store[type].get(d._id);
        if (!doc) throw Error('No ' + d._id);
        if ((nested[type] || []).some(([field]) => field in d))
          throw Error('Embedded documents in an update');
        if (type === 'Actor' && 'prototypeToken' in d) throw Error('Token settings in an update');
        merge(doc, d);
      }
      return list;
    },
  });
  // The party: one player's character, with a token on the scene the GM is looking at.
  const pc = make('Actor', {
    _id: 'pcWren0000000000',
    name: 'Wren',
    type: 'character',
    flags: {},
    system: {
      details: { level: 3 },
      attributes: { hp: { value: 9, max: 12 }, ac: { value: 15 }, inspiration: false },
      currency: { gp: 5 },
    },
    items: [{ _id: 'clsRogue00000000', name: 'Rogue', type: 'class', system: { levels: 3 } }],
  });
  pc.hasPlayerOwner = true;
  store.Actor.set(pc.id, pc);
  // A character sheet that is nobody's character (character builders and summons are made this way).
  const helper = make('Actor', {
    _id: 'pcBuilder0000000',
    name: 'Character Creator',
    type: 'character',
    flags: {},
    system: { details: { level: 0 }, attributes: { hp: { value: 0, max: 0 }, ac: { value: 10 } } },
    items: [],
  });
  store.Actor.set(helper.id, helper);
  const users = new Docs<any>([
    ['gm1', { id: 'gm1', name: 'Gamemaster', isGM: true, active: true }],
    ['sam1', { id: 'sam1', name: 'Sam', isGM: false, active: true, character: pc }],
  ]);
  const tavern = make('Scene', {
    _id: 'tavern0000000000',
    name: 'Tavern',
    width: 2000,
    height: 1500,
    grid: { size: 100 },
    flags: {},
    tokens: [{ _id: 'tokWren', actorId: pc.id, name: 'Wren', x: 0, y: 0, flags: {} }],
    ...(gen >= 14
      ? {
          levels: [{ _id: 'defaultLevel0000', name: 'Tavern', background: { src: null } }],
          initialLevel: 'defaultLevel0000',
        }
      : {}),
  });
  // A player character's token is linked: its actor is the character itself.
  tavern.tokens.get('tokWren').actor = pc;
  store.Scene.set(tavern.id, tavern);
  let combat: any = null,
    fights = 0;
  const makeCombat = (data: any) => {
    const combatants = new Docs<any>();
    const c: any = {
      id: 'combat' + ++fights,
      scene: data.scene,
      flags: data.flags || {},
      round: 0,
      turn: 0,
      started: false,
      combatants,
      get turns() {
        return [...combatants.values()].sort(
          (a, b) => (b.initiative ?? -99) - (a.initiative ?? -99),
        );
      },
      get combatant() {
        return c.started ? c.turns[c.turn] : undefined;
      },
      createEmbeddedDocuments: async (t: string, list: any[]) => {
        assert.equal(t, 'Combatant');
        for (const d of list) {
          const token = d.tokenId ? store.Scene.get(d.sceneId)?.tokens.get(d.tokenId) : null;
          const actor = token ? token.actor : d.actorId ? store.Actor.get(d.actorId) : null;
          const cb = {
            id: 'cb' + (combatants.size + 1),
            parent: c,
            name: d.name ?? token?.name ?? actor?.name,
            actorId: d.actorId,
            actor,
            tokenId: d.tokenId,
            hidden: !!d.hidden,
            initiative: null as number | null,
            defeated: false,
            get isDefeated() {
              return this.defeated || !!this.actor?.statuses?.has('dead');
            },
          };
          combatants.set(cb.id, cb);
          Hooks.call('createCombatant', cb);
        }
      },
      updateEmbeddedDocuments: async (t: string, list: any[]) => {
        assert.equal(t, 'Combatant');
        for (const d of list) {
          const cb = combatants.get(d._id);
          if (!cb) throw Error('No ' + d._id);
          merge(cb, d);
          Hooks.call('updateCombatant', cb, d);
        }
      },
      rollNPC: async () => {
        let n = 20;
        for (const t of c.turns) if (!t.actor?.hasPlayerOwner) t.initiative = n--;
        Hooks.call('updateCombatant');
      },
      startCombat: async () => {
        Object.assign(c, { started: true, round: 1, turn: 0 });
        Hooks.call('updateCombat', c);
      },
      nextTurn: async () => {
        c.turn++;
        if (c.turn >= c.turns.length) Object.assign(c, { turn: 0, round: c.round + 1 });
        Hooks.call('updateCombat', c);
      },
      previousTurn: async () => {
        c.turn = Math.max(0, c.turn - 1);
        Hooks.call('updateCombat', c);
      },
      delete: async () => {
        combat = null;
        Hooks.call('deleteCombat', c);
      },
    };
    return c;
  };
  const ChatMessage: any = {
    getSpeaker: () => ({ alias: 'Gamemaster' }),
    getWhisperRecipients: (who: string) => (who === 'GM' ? [{ id: 'gm1' }] : []),
    create: async (data: any, options: any = {}) => {
      const msg = {
        id: 'msg' + (messages.length + 1),
        author: { name: data.author || 'Gamemaster' },
        whisper: [],
        rolls: [],
        ...data,
      };
      messages.push({ msg, options });
      Hooks.call('createChatMessage', msg, options, 'gm1');
      return msg;
    },
  };
  ChatMessage.implementation = ChatMessage;
  class Roll {
    total = 0;
    dice: { results: { result: number }[] }[] = [];
    constructor(public formula: string) {}
    async evaluate() {
      const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula.replace(/\s/g, ''));
      if (!m) throw Error('Unreadable roll');
      const results = Array.from({ length: +m[1] }, () => ({ result: Math.ceil(+m[2] / 2) }));
      this.dice = [{ results }];
      this.total = results.reduce((s, r) => s + r.result, 0) + Number(m[3] || 0);
      return this;
    }
    async toMessage(data: any, o: any) {
      return ChatMessage.create({
        ...data,
        rolls: [{ formula: this.formula, total: this.total }],
        rollMode: o.rollMode,
      });
    }
  }
  const settings = new Map<string, { cfg: any; value: unknown }>();
  const menus = new Map<string, any>();
  // No DOM here, so rendering only marks the window open; the tests read the Director's HTML from director.html.
  class ApplicationV2 {
    rendered = false;
    constructor(public options: any = {}) {}
    async render(_o?: unknown) {
      this.rendered = true;
      return this;
    }
    async close() {
      this.rendered = false;
      (this as any)._onClose?.();
      return this;
    }
  }
  // Playlists: each sound plays for everyone, and the stand-in keeps which are playing.
  const playlists = new Docs<any>();
  let lists = 0,
    tracks = 0;
  const makePlaylist = (data: any) => {
    const sounds = new Docs<any>();
    const pl: any = {
      ...structuredClone(data),
      id: data._id || 'playlist' + ++lists,
      sounds,
      get playing() {
        return sounds.contents.some((x) => x.playing);
      },
      createEmbeddedDocuments: async (t: string, add: any[]) => {
        assert.equal(t, 'PlaylistSound');
        return add.map((e) => {
          const snd = { ...structuredClone(e), id: 'sound' + ++tracks, parent: pl, playing: false };
          sounds.set(snd.id, snd);
          return snd;
        });
      },
      playSound: async (snd: any) => {
        assert.equal(sounds.get(snd.id), snd, 'A sound of this playlist');
        snd.playing = true;
        played.push({ src: snd.path, volume: snd.volume, loop: !!snd.repeat, everyone: true });
      },
      stopSound: async (snd: any) => void (snd.playing = false),
      stopAll: async () => {
        for (const x of sounds.values()) x.playing = false;
      },
    };
    return pl;
  };
  const mod: any = {};
  let code = '';
  const game: any = {
    user: { id: 'gm1', name: 'Gamemaster', isGM: true },
    world: { id: 'seventh-bell', title: 'The Seventh Bell' },
    system: { id: 'dnd5e', version: '5.1.0' },
    version: gen >= 14 ? '14.370' : '13.350',
    release: { generation: gen },
    paused: true,
    // Foundry 13's way; 12 took (paused, push) instead of options.
    togglePause: (p?: boolean, opts: any = {}) => {
      assert.equal(typeof opts, 'object');
      game.paused = p ?? !game.paused;
      Hooks.call('pauseGame', game.paused);
      return game.paused;
    },
    modules: { get: (id: string) => (id === 'waypoint-bridge' ? mod : undefined) },
    settings: {
      register: (m: string, k: string, cfg: any) =>
        void settings.set(m + '.' + k, { cfg, value: undefined }),
      // Not Foundry's: where a setting is kept (client, user or world), for the tests.
      scopeOf: (m: string, k: string) => settings.get(m + '.' + k)?.cfg.scope,
      // Like Foundry, a menu's type has to be an application.
      registerMenu: (m: string, k: string, cfg: any) => {
        assert.ok(cfg.type?.prototype instanceof ApplicationV2, 'A menu type is an ApplicationV2');
        menus.set(m + '.' + k, cfg);
      },
      menus,
      get: (m: string, k: string) => {
        const s = settings.get(m + '.' + k)!;
        return s.value ?? s.cfg.default;
      },
      set: async (m: string, k: string, v: unknown) => {
        const s = settings.get(m + '.' + k)!;
        s.value = v;
        s.cfg.onChange?.(v);
        return v;
      },
    },
    collections: { get: (t: string) => store[t] },
    users,
    folders: store.Folder,
    journal: store.JournalEntry,
    tables: store.RollTable,
    actors: store.Actor,
    // The world's item directory: one item, copied onto a sheet when a reward has its name.
    items: new Docs<any>([
      [
        'potHealing000000',
        {
          id: 'potHealing000000',
          name: 'Potion of Healing',
          toObject: () => ({
            _id: 'potHealing000000',
            name: 'Potion of Healing',
            type: 'consumable',
            folder: 'fld0000000000000',
            system: { quantity: 1, rarity: 'common' },
            flags: {},
          }),
        },
      ],
    ]),
    playlists,
    scenes: Object.assign(store.Scene, {
      viewed: tavern,
      preload: async (id: string, everyone?: boolean) =>
        void preloads.push({ id, everyone: !!everyone }),
    }),
    time: {
      worldTime: 0,
      advance: async (s: number) => {
        game.time.worldTime += s;
        Hooks.call('updateWorldTime', game.time.worldTime, s, {}, 'gm1');
        return game.time.worldTime;
      },
    },
    keybindings: {
      register: (m: string, k: string, cfg: any) => void keybindings.set(m + '.' + k, cfg),
    },
    get combat() {
      return combat;
    },
  };
  const CONFIG: any = Object.fromEntries(
    Object.keys(store).map((t) => [t, { documentClass: documentClass(t) }]),
  );
  CONFIG.Combat = {
    documentClass: {
      create: async (data: any, o: any) => {
        combat = makeCombat(data);
        Hooks.call('createCombat', combat, o);
        return combat;
      },
    },
  };
  CONFIG.Playlist = {
    documentClass: {
      create: async (data: any) => {
        const pl = makePlaylist(data);
        playlists.set(pl.id, pl);
        return pl;
      },
    },
  };
  // Foundry 14 tokens stand on a level.
  CONFIG.Token = { documentClass: { schema: { fields: gen >= 14 ? { level: {} } : {} } } };
  const foundry = {
    audio: {
      AudioHelper: {
        play: async (data: any, everyone: boolean) => {
          played.push({
            src: data.src,
            volume: data.volume,
            loop: !!data.loop,
            everyone: !!everyone,
          });
          return {};
        },
      },
    },
    documents: {
      collections: {
        Journal: {
          show: async (entry: any, o: any) => {
            assert.equal(o.force, true);
            shown.push(entry.id);
          },
        },
      },
    },
    applications: {
      api: {
        ApplicationV2,
        DialogV2: {
          prompt: async () => code,
          confirm: async (o: any) => {
            confirms.push({ title: o?.window?.title || '', content: o?.content || '' });
            return answer;
          },
        },
      },
      apps: {
        FilePicker: {
          implementation: {
            createDirectory: async () => {
              throw Error('EEXIST');
            },
            upload: async (source: string, dir: string, file: File) => {
              assert.equal(source, 'data');
              const path = dir + '/' + file.name;
              uploads.push({ path, size: file.size, type: file.type });
              return opts.upload ? opts.upload(path) : { path };
            },
          },
        },
      },
    },
  };
  const ui = {
    notifications: Object.fromEntries(
      ['info', 'warn', 'error'].map((l) => [l, (t: string) => void notes.push([l, t])]),
    ),
  };
  // The browser sends the page's origin with every request, and sends a request again when the connection it had kept open
  // turns out to be closed. Node does neither, so the stand-in does.
  const pageFetch = (url: string, init: any = {}) => {
    const send = () => fetch(url, { ...init, headers: { ...init.headers, Origin: origin } });
    return send().catch((e) => {
      if (e.cause?.code !== 'ECONNRESET') throw e;
      return send();
    });
  };
  const globals = {
    game,
    ui,
    Hooks,
    foundry,
    CONFIG,
    ChatMessage,
    Roll,
    fetch: opts.fetch || pageFetch,
    console: {
      warn: (...a: unknown[]) => void notes.push(['console', a.join(' ')]),
      info: (...a: unknown[]) => void notes.push(['console', a.join(' ')]),
    },
  };
  return {
    store,
    notes,
    shown,
    activated,
    uploads,
    messages,
    played,
    preloads,
    confirms,
    keybindings,
    game,
    Hooks,
    CONFIG,
    load: (script: string) =>
      new Function(...Object.keys(globals), script)(...Object.values(globals)),
    setCode: (c: string) => void (code = c),
    // What the GM answers in the next confirm dialogs.
    setAnswer: (yes: boolean) => void (answer = yes),
    setCanvas: (c: { scene?: any; level?: any } | null) => {
      if (c) (globalThis as any).canvas = c;
      else delete (globalThis as any).canvas;
    },
    // A click on a menu's button in Configure Settings, the way Foundry opens it.
    openMenu: (key: string) => new (menus.get(key)!.type)().render({ force: true }),
    create: (type: string, data: any) =>
      documentClass(type).createDocuments([data], { keepId: true }),
    say: (author: string, text: string, extra: any = {}) =>
      ChatMessage.create({
        author,
        speaker: { alias: author },
        content: '<p>' + text + '</p>',
        ...extra,
      }),
  };
}
