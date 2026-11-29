// A stand-in for the parts of Foundry 13 the Waypoint Bridge module uses: documents with embedded pages and notes,
// settings, hooks, chat, rolls, the combat tracker, the file picker and the pairing dialog.
// The unit tests (scripts/test-playbook.ts) and the UI harness (scripts/ui-foundry-live.cjs, through its build in
// .sites-runtime/ui-harness) run the real module script in it.
/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from 'node:assert/strict';

export class Docs<T> extends Map<string, T> {
  get contents() {
    return [...this.values()];
  }
}

export function mockWorld(origin: string) {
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
    call: (n: string, ...a: any[]) => {
      for (const fn of [...(hooks[n] || [])]) fn(...a);
    },
  };
  const notes: [string, string][] = [],
    shown: string[] = [],
    activated: string[] = [],
    uploads: { path: string; size: number; type: string }[] = [],
    messages: { msg: any; options: any }[] = [];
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
  const nested: Record<string, [string, string]> = {
    JournalEntry: ['pages', 'JournalEntryPage'],
    RollTable: ['results', 'TableResult'],
    Scene: ['notes', 'Note'],
  };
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
      const [field, sub] = n;
      const list = new Docs<any>();
      const child = (e: any) => ({ ...structuredClone(e), id: e._id, parent: doc });
      for (const e of data[field] || []) list.set(e._id, child(e));
      doc[field] = list;
      doc.createEmbeddedDocuments = async (t: string, add: any[], o: any) => {
        assert.equal(t, sub);
        assert.ok(o?.keepId, 'embedded ids kept');
        for (const e of add) {
          if (list.has(e._id)) throw Error('Duplicate ' + e._id);
          list.set(e._id, child(e));
        }
      };
      doc.updateEmbeddedDocuments = async (t: string, change: any[], o: any) => {
        assert.equal(t, sub);
        for (const e of change) {
          const old = list.get(e._id);
          if (!old) throw Error('No ' + e._id);
          merge(old, e);
          if (t === 'JournalEntryPage')
            Hooks.call('updateJournalEntryPage', old, e, o || {}, 'gm1');
        }
      };
      doc.deleteEmbeddedDocuments = async (t: string, ids: string[]) => {
        assert.equal(t, sub);
        for (const id of ids) list.delete(id);
      };
    }
    if (type === 'Scene') {
      doc.tokens = new Docs<any>();
      doc.activate = async () => void activated.push(doc.id);
      doc.view = async () => {};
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
        if (nested[type] && nested[type][0] in d) throw Error('Embedded documents in an update');
        merge(doc, d);
      }
      return list;
    },
  });
  // The party: one player's character, with a token on the scene the GM is looking at.
  const pc = {
    _id: 'pcWren0000000000',
    id: 'pcWren0000000000',
    name: 'Wren',
    hasPlayerOwner: true,
    flags: {},
    system: { attributes: { hp: { value: 9, max: 12 } } },
  };
  store.Actor.set(pc.id, pc);
  const tavern = make('Scene', { _id: 'tavern0000000000', name: 'Tavern', flags: {} });
  tavern.tokens.set('tokWren', { id: 'tokWren', actorId: pc.id, actor: pc });
  store.Scene.set(tavern.id, tavern);
  let combat: any = null,
    fights = 0;
  const makeCombat = (data: any) => {
    const combatants = new Docs<any>();
    const c: any = {
      id: 'combat' + ++fights,
      scene: data.scene,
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
          const actor = d.actorId ? store.Actor.get(d.actorId) : null;
          const cb = {
            id: 'cb' + (combatants.size + 1),
            name: d.name ?? actor?.name,
            actorId: d.actorId,
            actor,
            tokenId: d.tokenId,
            hidden: !!d.hidden,
            initiative: null as number | null,
          };
          combatants.set(cb.id, cb);
          Hooks.call('createCombatant', cb);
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
  const mod: any = {};
  let code = '';
  const game: any = {
    user: { id: 'gm1', name: 'Gamemaster', isGM: true },
    world: { id: 'seventh-bell', title: 'The Seventh Bell' },
    system: { id: 'dnd5e', version: '5.1.0' },
    version: '13.350',
    release: { generation: 13 },
    modules: { get: (id: string) => (id === 'waypoint-bridge' ? mod : undefined) },
    settings: {
      register: (m: string, k: string, cfg: any) =>
        void settings.set(m + '.' + k, { cfg, value: undefined }),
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
    journal: store.JournalEntry,
    tables: store.RollTable,
    actors: store.Actor,
    scenes: Object.assign(store.Scene, { viewed: tavern }),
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
  const foundry = {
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
      api: { DialogV2: { prompt: async () => code } },
      apps: {
        FilePicker: {
          implementation: {
            createDirectory: async () => {
              throw Error('EEXIST');
            },
            upload: async (source: string, dir: string, file: File) => {
              assert.equal(source, 'data');
              uploads.push({ path: dir + '/' + file.name, size: file.size, type: file.type });
              return { path: dir + '/' + file.name };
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
  // The browser sends the page's origin with every request; Node doesn't, so the stand-in adds it.
  const pageFetch = (url: string, init: any = {}) =>
    fetch(url, { ...init, headers: { ...init.headers, Origin: origin } });
  const globals = {
    game,
    ui,
    Hooks,
    foundry,
    CONFIG,
    ChatMessage,
    Roll,
    fetch: pageFetch,
    console: { warn: (...a: unknown[]) => void notes.push(['console', a.join(' ')]) },
  };
  return {
    store,
    notes,
    shown,
    activated,
    uploads,
    messages,
    game,
    Hooks,
    load: (script: string) =>
      new Function(...Object.keys(globals), script)(...Object.values(globals)),
    setCode: (c: string) => void (code = c),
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
