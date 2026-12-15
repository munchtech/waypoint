// The part of the Foundry import that runs inside Foundry, shared by the import macro (lib/foundry-macro.ts) and the
// Waypoint Bridge module (lib/foundry-module.ts). It defines `waypointApply(data, opts)`, which creates or updates the
// folders, journal entries, roll tables, dnd5e NPCs and scenes in a Waypoint bundle and moves documents Waypoint no
// longer has into a GM-only folder. Ids come from the bundle, so applying it again updates the same documents; pages,
// notes and items the DM added in Foundry stay. The text below is JavaScript for Foundry 10 and newer, not Waypoint code.
export const foundryApplyCore = String.raw`async function waypointApply(data, opts) {
  opts = opts || {};
  const gen = opts.gen;
  // Passed to every create and update, so the module's own hooks can tell its changes from the DM's.
  const extra = opts.options || {};
  const tally = { created: 0, updated: 0, retired: 0 };
  const failed = [];
  const why = (e) => (e && e.message ? e.message : String(e));
  const withExtra = (o) => Object.assign({}, o, extra);
  // A batch goes in one request; if it fails, its documents go one at a time so one bad document doesn't stop the rest.
  async function each(type, list, run) {
    if (!list.length) return 0;
    try {
      await run(list);
      return list.length;
    } catch (batchError) {
      let ok = 0;
      for (const d of list)
        try {
          await run([d]);
          ok++;
        } catch (e) {
          failed.push(type + ' "' + (d.name || d.text || d._id) + '": ' + why(e));
        }
      return ok;
    }
  }
  // Creates the documents Foundry doesn't have yet and updates the ones it does. Returns the ones that were already there.
  async function save(type, docs, forUpdate) {
    const cls = CONFIG[type].documentClass;
    const have = game.collections.get(type);
    const fresh = docs.filter((d) => !have.has(d._id));
    const known = docs.filter((d) => have.has(d._id));
    tally.created += await each(type, fresh, (list) =>
      cls.createDocuments(list, withExtra({ keepId: true, keepEmbeddedIds: true })),
    );
    tally.updated += await each(type, known.map(forUpdate || ((d) => d)), (list) =>
      cls.updateDocuments(list, withExtra({})),
    );
    return known;
  }
  const without = (...keys) => (d) => {
    const copy = Object.assign({}, d);
    for (const k of keys) delete copy[k];
    return copy;
  };
  const key = (doc) => (doc && doc.flags && doc.flags.world ? doc.flags.world.waypoint : undefined);
  const dnd5e = game.system && game.system.id === 'dnd5e';
  // Embedded documents (journal pages, scene notes) of a document that was already there: Waypoint's are updated or
  // added by id or key, and with prune, the Waypoint ones the bundle no longer has are deleted. The DM's own stay.
  async function embed(parent, type, field, list, label, prune) {
    const coll = parent[field];
    const byKey = new Map(coll.contents.map((p) => [key(p), p.id]));
    const update = [];
    const create = [];
    const keep = new Set();
    for (const p of list) {
      const at = coll.has(p._id) ? p._id : byKey.get(key(p));
      if (at) {
        keep.add(at);
        update.push(Object.assign({}, p, { _id: at }));
      } else create.push(p);
    }
    const gone = prune
      ? coll.contents.filter((p) => key(p) !== undefined && !keep.has(p.id)).map((p) => p.id)
      : [];
    try {
      if (update.length) await parent.updateEmbeddedDocuments(type, update, withExtra({}));
      if (create.length)
        await parent.createEmbeddedDocuments(type, create, withExtra({ keepId: true }));
      if (gone.length) await parent.deleteEmbeddedDocuments(type, gone, withExtra({}));
    } catch (e) {
      failed.push(label + ': ' + why(e));
    }
  }

  // Folders, parents before the folders inside them. Creature folders only where creatures are made.
  const folders = (data.folders || []).filter((f) => f.type !== 'Actor' || dnd5e);
  await save('Folder', folders.filter((f) => !f.folder));
  await save('Folder', folders.filter((f) => f.folder));

  // Journal entries. An entry that is already there gets its Waypoint pages updated or added; other pages stay.
  const knownEntries = await save('JournalEntry', data.journal || [], without('pages'));
  for (const j of knownEntries) {
    const entry = game.journal.get(j._id);
    if (entry) await embed(entry, 'JournalEntryPage', 'pages', j.pages, 'Journal entry "' + j.name + '" pages', !!j.prune);
  }

  // Roll tables. Foundry 13 names a text result and keeps its formatting as the description; older versions use text.
  const result = (r) => {
    const base = { _id: r._id, range: r.range, weight: r.weight, drawn: false };
    if (gen >= 13)
      return Object.assign(base, {
        type: 'text',
        name: r.name,
        description: r.text.indexOf('<') >= 0 ? r.text : '',
      });
    return Object.assign(base, { type: gen >= 11 ? 'text' : 0, text: r.text });
  };
  const tables = (data.tables || []).map((t) => Object.assign({}, t, { results: t.results.map(result) }));
  const knownTables = await save('RollTable', tables, without('results'));
  for (const t of knownTables) {
    const table = game.tables.get(t._id);
    if (!table) continue;
    try {
      const old = table.results.contents.map((r) => r.id);
      if (old.length) await table.deleteEmbeddedDocuments('TableResult', old, withExtra({}));
      await table.createEmbeddedDocuments('TableResult', t.results, withExtra({ keepId: true }));
    } catch (e) {
      failed.push('Roll table "' + t.name + '" results: ' + why(e));
    }
  }

  // Creatures become dnd5e NPCs; in other systems they stay as the stat block journal pages. A creature with a full
  // sheet (a.dnd5e) brings its attacks, saves and traits as items, in the dnd5e 4 activity shape or the older one, and a
  // prototype token. An actor that is already there keeps the DM's token settings and own items.
  let skipped = 0;
  const actors = data.actors || [];
  if (actors.length && dnd5e) {
    const v4 = Number(String((game.system && game.system.version) || '0').split('.')[0]) >= 4;
    // Token pictures from Waypoint go on new actors and their tokens. An actor already there gets one only when
    // Waypoint's picture is new, so a picture the DM chose in Foundry stays until then.
    const art = {};
    const sent = {};
    const told = {};
    const artOf = (doc) => (doc && doc.flags && doc.flags.world && doc.flags.world.waypointArt) || '';
    for (const a of actors) {
      if (!a.art || !opts.asset || artOf(game.actors.get(a._id)) === a.art.id) continue;
      try {
        // One picture can serve several stat blocks (Hushman for each kind of Hushman); it goes over once.
        if (!sent[a.art.id]) sent[a.art.id] = opts.asset(a.art, 'waypoint/tokens');
        art[a._id] = await sent[a.art.id];
      } catch (e) {
        if (!told[a.art.id]) failed.push('Actor "' + a.name + '" token picture: ' + why(e));
        told[a.art.id] = true;
      }
    }
    const pictured = (a, d) => {
      const src = art[a._id];
      if (!src) return d;
      const token = d.prototypeToken || { name: a.name };
      const world = Object.assign({}, d.flags && d.flags.world, { waypointArt: a.art.id });
      return Object.assign(d, {
        img: src,
        prototypeToken: Object.assign({}, token, { texture: Object.assign({}, token.texture, { src }) }),
        flags: Object.assign({}, d.flags, { world }),
      });
    };
    const actor = (a) => {
      const bio = { biography: { value: a.biography } };
      if (a.dnd5e) {
        const s = a.dnd5e.system;
        const system = Object.assign({}, s, { details: Object.assign({}, s.details, bio) });
        return {
          _id: a._id,
          name: a.name,
          type: 'npc',
          folder: a.folder,
          system,
          items: v4 ? a.dnd5e.items.v4 : a.dnd5e.items.v3,
          prototypeToken: Object.assign({ name: a.name }, a.dnd5e.token),
          flags: a.flags,
        };
      }
      const system = { details: bio, attributes: {}, abilities: {} };
      if (a.cr !== null) system.details.cr = a.cr;
      if (a.ac !== null) system.attributes.ac = { flat: a.ac, calc: 'flat' };
      if (a.hp !== null) system.attributes.hp = { value: a.hp, max: a.hp, formula: a.hpFormula };
      if (a.speed !== null) system.attributes.movement = { walk: a.speed };
      for (const k of Object.keys(a.abilities)) system.abilities[k] = { value: a.abilities[k] };
      return { _id: a._id, name: a.name, type: 'npc', folder: a.folder, system, flags: a.flags };
    };
    const list = actors.map((a) => pictured(a, actor(a)));
    const knownActors = await save('Actor', list, without('type', 'items', 'prototypeToken'));
    for (const a of knownActors) {
      const doc = game.actors.get(a._id);
      if (doc && a.items) await embed(doc, 'Item', 'items', a.items, 'Actor "' + a.name + '" items', true);
      if (doc && art[a._id])
        try {
          await doc.update({ prototypeToken: { texture: { src: art[a._id] } } });
        } catch (e) {
          failed.push('Actor "' + a.name + '" token picture: ' + why(e));
        }
    }
  } else skipped = actors.length;

  // Maps become scenes, hidden from the scene bar. The image comes from Waypoint (opts.asset uploads it into Foundry's
  // data folder); shared pins become notes, each linked to a journal entry players can see, and the DM's own pins become
// hidden text drawings, which only the GM sees.
  // Foundry 14 keeps a scene's image on its level; older versions keep it on the scene. A scene that is already there
  // keeps its image when no new one came.
  const onLevel = gen >= 14;
  const meta = CONFIG.Scene && CONFIG.Scene.documentClass && CONFIG.Scene.documentClass.metadata;
  const levelId = (meta && meta.defaultLevelId) || 'defaultLevel0000';
  const images = {};
  const scenes = [];
  // A scene whose new image did not arrive is saved without its hash, so the next sync sends it, and its image, again.
  const unhashed = (scene) => {
    const world = Object.assign({}, scene.flags && scene.flags.world, { waypointHash: '' });
    scene.flags = Object.assign({}, scene.flags, { world });
  };
  for (const s of data.scenes || []) {
    const scene = Object.assign({}, s);
    delete scene.asset;
    let src = null;
    if (s.asset && opts.asset)
      try {
        src = await opts.asset(s.asset);
      } catch (e) {
        failed.push('Scene "' + s.name + '" image: ' + why(e));
        unhashed(scene);
      }
    const background = Object.assign({}, s.background, { src });
    const known = game.scenes.has(s._id);
    if (src) images[s._id] = background;
    if (onLevel || (known && !src)) delete scene.background;
    else scene.background = background;
    if (onLevel && !known) {
      scene.levels = [{ _id: levelId, name: s.name, background }];
      scene.initialLevel = levelId;
    }
    scenes.push(scene);
  }
  if (scenes.length) {
    // Walls, doors and lights from a Dungeon Alchemist export (key "vtt"), and the lighting where this Foundry keeps it.
    const vttOf = (s) => (s && s.flags && s.flags.world && s.flags.world.waypointVtt) || '';
    const lighting = (s) =>
      gen >= 12
        ? { environment: { darknessLevel: s.darkness || 0, globalLight: { enabled: !!s.globalLight } } }
        : { darkness: s.darkness || 0, globalLight: !!s.globalLight };
    const hadVtt = {};
    const lit = {};
    for (const s of scenes) {
      if (game.scenes.has(s._id)) hadVtt[s._id] = vttOf(game.scenes.get(s._id));
      lit[s._id] = lighting(s);
      delete s.darkness;
      delete s.globalLight;
      if (vttOf(s) && !game.scenes.has(s._id)) Object.assign(s, lit[s._id]);
    }
    // A scene that is already there keeps the DM's grid, lighting, walls, ownership and scene-bar choices, until a new
    // export of its map comes from Waypoint.
    const knownScenes = await save('Scene', scenes, without('notes', 'drawings', 'walls', 'lights', 'navigation', 'ownership', 'grid', 'padding', 'tokenVision'));
    for (const s of knownScenes) {
      const scene = game.scenes.get(s._id);
      if (!scene) continue;
      if (vttOf(s) !== (hadVtt[s._id] || ''))
        try {
          const ours = (coll) => coll.contents.filter((d) => key(d) === 'vtt').map((d) => d.id);
          const oldWalls = ours(scene.walls),
            oldLights = ours(scene.lights);
          if (oldWalls.length) await scene.deleteEmbeddedDocuments('Wall', oldWalls, withExtra({}));
          if (oldLights.length) await scene.deleteEmbeddedDocuments('AmbientLight', oldLights, withExtra({}));
          if (s.walls && s.walls.length) await scene.createEmbeddedDocuments('Wall', s.walls, withExtra({}));
          if (s.lights && s.lights.length) await scene.createEmbeddedDocuments('AmbientLight', s.lights, withExtra({}));
          if (vttOf(s)) await scene.update(Object.assign({ grid: s.grid, tokenVision: s.tokenVision }, lit[s._id]), withExtra({}));
        } catch (e) {
          failed.push('Scene "' + s.name + '" walls and lights: ' + why(e));
        }
      if (onLevel && images[s._id])
        try {
          const level = scene.initialLevel || scene.firstLevel || (scene.levels && scene.levels.contents[0]);
          if (level) await scene.updateEmbeddedDocuments('Level', [{ _id: level.id, background: images[s._id] }], withExtra({}));
          else
            await scene.createEmbeddedDocuments('Level', [{ _id: levelId, name: s.name, background: images[s._id] }], withExtra({ keepId: true }));
        } catch (e) {
          failed.push('Scene "' + s.name + '" image: ' + why(e));
          try {
            await scene.update({ flags: { world: { waypointHash: '' } } }, withExtra({}));
          } catch (e2) {
            // The failure is reported already; a full resend still brings the image.
          }
        }
      await embed(scene, 'Note', 'notes', s.notes, 'Scene "' + s.name + '" pins', true);
      // The DM's own pins, as hidden labels. A Waypoint before them sent none, and leaves the DM's own drawings alone.
      await embed(scene, 'Drawing', 'drawings', s.drawings || [], 'Scene "' + s.name + '" DM labels', true);
    }
  }

  // What Waypoint no longer has goes to a GM-only folder instead of being deleted, so nothing the DM built on is lost.
  const retire = data.retire || [];
  if (retire.length) {
    const folderFor = {};
    for (const f of data.retiredFolders || []) folderFor[f.type] = f._id;
    await save('Folder', (data.retiredFolders || []).filter((f) => !game.collections.get('Folder').has(f._id)));
    const byType = {};
    for (const r of retire) (byType[r.type] = byType[r.type] || []).push(r);
    for (const type of Object.keys(byType)) {
      const have = game.collections.get(type);
      const list = byType[type]
        .filter((r) => have && have.has(r.id))
        .map((r) => {
          const change = { _id: r.id, ownership: { default: 0 }, flags: { world: { waypointRetired: true } } };
          if (type === 'Scene') change.navigation = false;
          else if (folderFor[type]) change.folder = folderFor[type];
          return change;
        });
      tally.retired += await each(type, list, (l) => CONFIG[type].documentClass.updateDocuments(l, withExtra({})));
    }
  }
  return { created: tally.created, updated: tally.updated, retired: tally.retired, failed, skipped };
}
`;
