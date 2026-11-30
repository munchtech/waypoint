// The table half of the Waypoint Bridge core (see lib/foundry-module.ts): what makes Foundry easy to run for the GM.
// The Director window (the campaign as Waypoint knows it, for the GM alone), the combat copilot (tactics, recharges,
// legendary and lair actions, morale, XP), Waypoint's sound library (ambience, fight music, stingers), chat commands
// and table markers, tagged regions (ambushes, traps, secrets, ambience, spawn points), world time, the session (start,
// breaks, spotlight, recap, end) and the prep checker. JavaScript for Foundry 12 and newer inside a String.raw template:
// no backticks and no dollar-brace. It shares one function scope with lib/foundry-module-core.ts.
//
// Nothing here shows DM-only text to players on its own: what players see is only ever posted by a GM's click (or a
// command the GM typed), and the GM's own notes (region text, DCs, fight notes) stay in this browser's client settings,
// never in documents or flags that players' browsers receive.
export const tableCore = String.raw`
// ---- The GM's notes, kept in this browser only.
function notesGet() {
  try {
    return game.settings.get(ID, 'notes') || {};
  } catch (e) {
    return {};
  }
}
async function notesSet(change) {
  try {
    await game.settings.set(ID, 'notes', Object.assign({}, notesGet(), change));
  } catch (e) {
    // An older loader without the setting: kept for this visit only.
  }
}
// How the GM tagged each region (Director › Prep), by region id: kept here, not on the region, because every player's
// browser receives the scene's regions.
const tagOf = (r) => (r ? (notesGet().regions || {})[r.id] || {} : {});
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min ago';
};
const mins = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
};
const D2 = () => foundry.applications && foundry.applications.api && foundry.applications.api.DialogV2;
async function confirm(title, html) {
  const D = D2();
  if (!D || !D.confirm) return globalThis.confirm ? globalThis.confirm(plain(html)) : false;
  return !!(await D.confirm({ window: { title }, content: html, rejectClose: false }));
}
const dnd5e = () => game.system && game.system.id === 'dnd5e';
const currentScene = () => (globalThis.canvas && canvas.scene) || game.scenes.viewed || null;
const mapOf = (scene) => {
  const k = key(scene);
  return k && k.indexOf('scene:') === 0 ? k.slice(6) : '';
};
const entryFor = (pageId) => game.journal.contents.find((j) => key(j) === 'page:' + pageId) || null;
const gridOf = (scene) => (scene && scene.grid && scene.grid.size) || 100;

// ---- Sound: Waypoint's library (desktop/data/sounds), copied into the world the first time each sound plays.
const audio = {
  catalog: null,
  ambience: '',
  music: '',
  saved: '',
  async list() {
    if (!audio.catalog) {
      const r = await call('GET', '/v1/sounds');
      audio.catalog = Array.isArray(r.sounds) ? r.sounds : [];
    }
    return audio.catalog;
  },
  find(id) {
    return (audio.catalog || []).find((s) => s.id === id) || null;
  },
  volume(s) {
    return Math.max(0, Math.min(1, (Number(s && s.volume) || 0.7) * Number(opt('volume'))));
  },
  async path(id) {
    let cache = {};
    try {
      cache = game.settings.get(ID, 'sounds') || {};
    } catch (e) {
      // An older loader: copied again next visit.
    }
    if (cache[id]) return cache[id];
    const res = await lfetch(state.url + '/v1/sound/' + encodeURIComponent(id), authed());
    if (!res.ok) throw new Error('Waypoint did not send the sound "' + id + '".');
    const blob = await res.blob();
    const p = await store('waypoint/sounds', new File([blob], id + '.mp3', { type: 'audio/mpeg' }), 'sound');
    try {
      await game.settings.set(ID, 'sounds', Object.assign({}, cache, { [id]: p }));
    } catch (e) {
      // Not kept; it is copied again next time.
    }
    return p;
  },
  // A one-off sound for everyone at the table.
  async stinger(id) {
    const s = audio.find(id) || { id, volume: 0.8 };
    const src = await audio.path(id);
    const AH = (foundry.audio && foundry.audio.AudioHelper) || globalThis.AudioHelper;
    if (!AH) throw new Error('This Foundry cannot play sounds.');
    return AH.play({ src, volume: audio.volume(s), autoplay: true, loop: false }, true);
  },
  async playlist(kind) {
    const flag = 'playlist:' + kind;
    const pl = list(game.playlists).find((p) => key(p) === flag);
    if (pl) return pl;
    const P = CONFIG.Playlist.documentClass;
    return P.create(
      { name: kind === 'music' ? 'Waypoint Music' : 'Waypoint Ambience', mode: -1, flags: { world: { waypoint: flag } } },
      { waypoint: true },
    );
  },
  // A loop (ambience or music) for everyone, in Waypoint's playlist, so the GM can see and stop it in Foundry too.
  async loop(id, kind) {
    const s = audio.find(id);
    if (!s) throw new Error('Waypoint has no sound "' + id + '".');
    const pl = await audio.playlist(kind);
    const k = 'sound:' + id;
    let snd = list(pl.sounds).find((x) => key(x) === k);
    if (!snd) {
      const path = await audio.path(id);
      const made = await pl.createEmbeddedDocuments(
        'PlaylistSound',
        [{ name: s.title, path, repeat: true, volume: audio.volume(s), flags: { world: { waypoint: k } } }],
        { waypoint: true },
      );
      snd = made[0];
    }
    for (const other of list(pl.sounds)) if (other.playing && other.id !== snd.id) await pl.stopSound(other);
    if (!snd.playing) await pl.playSound(snd);
    audio[kind] = id;
    return snd;
  },
  async stop(kind) {
    const pl = list(game.playlists).find((p) => key(p) === 'playlist:' + kind);
    if (pl) await pl.stopAll();
    audio[kind] = '';
  },
  async play(id, action) {
    await audio.list();
    if (action === 'stop' || id === 'stop') {
      const s = audio.find(id);
      await audio.stop(s && s.kind === 'music' ? 'music' : 'ambience');
      return director.refresh();
    }
    const s = audio.find(id);
    if (!s) throw new Error('Waypoint has no sound "' + id + '".');
    if (action === 'preview') return audio.preview(id);
    if (s.kind === 'stinger') await audio.stinger(id);
    else await audio.loop(id, s.kind === 'music' ? 'music' : 'ambience');
    if (s.kind === 'ambience') {
      table.suggested = '';
      const scene = currentScene();
      if (mapOf(scene)) queue({ type: 'ambience-pick', map: mapOf(scene), sound: id });
    }
    pill();
    director.refresh();
  },
  // Heard by the GM alone, in this browser, before playing it for the table.
  async preview(id) {
    const res = await lfetch(state.url + '/v1/sound/' + encodeURIComponent(id), authed());
    if (!res.ok) throw new Error('Waypoint did not send the sound "' + id + '".');
    const url = URL.createObjectURL(await res.blob());
    if (audio.previewing) audio.previewing.pause();
    const a = new Audio(url);
    a.volume = audio.volume(audio.find(id));
    audio.previewing = a;
    a.onended = () => URL.revokeObjectURL(url);
    await a.play();
  },
  // Fight music: the ambience pauses, a stinger, the fight loop; the ambience comes back after.
  async fight(id) {
    await audio.list();
    audio.saved = audio.ambience;
    if (audio.ambience) await audio.stop('ambience');
    await audio.stinger('combat-start').catch(() => {});
    if (audio.find(id)) await audio.loop(id, 'music');
  },
  async fightEnd() {
    if (!audio.music && !audio.saved) return;
    await audio.stop('music');
    if (audio.saved) await audio.loop(audio.saved, 'ambience').catch(() => {});
    audio.saved = '';
  },
};

// ---- The combat copilot: whispers for the GM as turns come round.
function actorNotes(actor) {
  const out = { legendary: 0, recharge: [], lair: false, resistances: 0 };
  if (!actor) return out;
  const s = actor.system || {};
  const r = s.resources || {};
  if (r.legact && Number(r.legact.max)) out.legendary = Number(r.legact.max);
  if (r.lair && (r.lair.value || r.lair.initiative)) out.lair = true;
  if (r.legres && Number(r.legres.max)) out.resistances = Number(r.legres.max);
  for (const item of list(actor.items)) {
    const u = (item.system && item.system.uses) || {};
    const rc = (item.system && item.system.recharge) || {};
    const rec = Array.isArray(u.recovery) ? u.recovery.find((x) => x.period === 'recharge') : null;
    const min = rec ? Number(rec.formula) : Number(rc.value);
    if (min >= 2 && min <= 6) out.recharge.push({ name: item.name, min });
  }
  // A Waypoint creature keeps its stat block in its biography.
  const bio = String((s.details && s.details.biography && s.details.biography.value) || '');
  if (!out.legendary) {
    const m = /can take (\d+) legendary actions/i.exec(plain(bio));
    if (m) out.legendary = Number(m[1]);
  }
  if (!out.lair && /\blair actions?\b/i.test(bio)) out.lair = true;
  if (!out.recharge.length) {
    const re = /([A-Z][\w' -]{1,40}?)\s*\(Recharge (\d)(?:\s*[–-]\s*6)?\)/g;
    let m;
    while ((m = re.exec(plain(bio))) && out.recharge.length < 6)
      if (!out.recharge.some((x) => x.name === m[1].trim())) out.recharge.push({ name: m[1].trim(), min: Number(m[2]) });
  }
  return out;
}
const fights = {};
function remember(combat, notes) {
  fights[combat.id] = notes;
  const kept = notesGet().fights || {};
  const ids = Object.keys(kept).slice(-4);
  const next = {};
  for (const id of ids) next[id] = kept[id];
  next[combat.id] = notes;
  notesSet({ fights: next });
}
function fightNotes(combat) {
  if (!fights[combat.id]) fights[combat.id] = (notesGet().fights || {})[combat.id] || { creatures: {} };
  const n = fights[combat.id];
  if (!n.creatures) n.creatures = {};
  for (const cb of combat.turns || [])
    if (cb.actor && !cb.actor.hasPlayerOwner && !n.creatures[cb.actorId]) n.creatures[cb.actorId] = actorNotes(cb.actor);
  return n;
}
const npcs = (combat) => (combat.turns || []).filter((cb) => cb.actor && !cb.actor.hasPlayerOwner);
const turns = {};
const charge = {};
const legact = {};
const resist = {};
// What dnd5e itself tracks about a recharge ability, when it does: true (ready), false (spent) or null (we roll).
function tracked(actor, name) {
  const item = list(actor && actor.items).find((i) => i.name === name);
  if (!item || !item.system) return null;
  const u = item.system.uses || {};
  if (Array.isArray(u.recovery) && u.recovery.some((x) => x.period === 'recharge') && typeof u.value === 'number') return u.value > 0;
  if (item.system.recharge && typeof item.system.recharge.charged === 'boolean') return item.system.recharge.charged;
  return null;
}
async function rollRecharge(min) {
  const r = new Roll('1d6');
  await r.evaluate();
  return { ok: r.total >= min, total: r.total };
}
function legactLeft(cb, n) {
  const r = cb.actor && cb.actor.system && cb.actor.system.resources && cb.actor.system.resources.legact;
  if (r && typeof r.value === 'number' && Number(r.max)) return r.value;
  return legact[cb.id] === undefined ? n.legendary : legact[cb.id];
}
async function fightBegan(combat) {
  if (session.now()) session.count('fights');
}
async function turn(combat) {
  if (!combat || !combat.started) return;
  const k = combat.round + ':' + combat.turn;
  const seen = turns[combat.id] || {};
  if (seen.k === k) return;
  const first = !seen.k;
  const newRound = seen.round !== combat.round;
  turns[combat.id] = { k, round: combat.round, met: seen.met || {} };
  const n = fightNotes(combat);
  if (first && opt('music')) {
    const legendary = npcs(combat).some((cb) => (n.creatures[cb.actorId] || {}).legendary > 0);
    audio.fight(n.music || (legendary ? 'music-boss' : 'music-combat')).catch((e) => console.warn('Waypoint music: ' + e.message));
  }
  if (!opt('copilot')) return director.refresh();
  const lines = [];
  if (first && (n.tactics || n.exit))
    lines.push(
      (n.title ? '<strong>' + esc(n.title) + '</strong>' : '') +
        (n.tactics ? '<p><em>Tactics:</em> ' + esc(n.tactics) + '</p>' : '') +
        (n.exit ? '<p><em>Way out:</em> ' + esc(n.exit) + '</p>' : ''),
    );
  if (newRound && npcs(combat).some((cb) => (n.creatures[cb.actorId] || {}).lair))
    lines.push('<p><strong>Round ' + combat.round + ':</strong> lair action on initiative 20 (losing ties).</p>');
  const cb = combat.combatant;
  if (cb && cb.actor && !cb.actor.hasPlayerOwner && !cb.isDefeated) {
    const c = n.creatures[cb.actorId] || {};
    const met = turns[combat.id].met;
    const bits = [];
    if (c.legendary) {
      legact[cb.id] = c.legendary;
      bits.push('Legendary actions back to ' + c.legendary + '.');
    }
    if (c.resistances) {
      if (resist[cb.id] === undefined) resist[cb.id] = c.resistances;
      bits.push('Legendary Resistance left: ' + resist[cb.id] + '.');
    }
    for (const r of c.recharge || []) {
      charge[cb.id] = charge[cb.id] || {};
      const t = tracked(cb.actor, r.name);
      if (t !== null) bits.push(esc(r.name) + ': ' + (t ? 'ready' : 'spent') + '.');
      else if (!met[cb.id] || charge[cb.id][r.name] === undefined) {
        charge[cb.id][r.name] = true;
        bits.push(esc(r.name) + ': ready.');
      } else if (charge[cb.id][r.name]) bits.push(esc(r.name) + ': ready.');
      else {
        const roll = await rollRecharge(r.min);
        charge[cb.id][r.name] = roll.ok;
        bits.push(esc(r.name) + ': recharge ' + r.min + '–6, rolled ' + roll.total + (roll.ok ? ', ready.' : ', not yet.'));
      }
    }
    if (c.tactics && !met[cb.id]) bits.push('<em>' + esc(c.tactics) + '</em>');
    met[cb.id] = true;
    if (bits.length)
      lines.push(
        '<p><strong>' + esc(cb.name) + '</strong></p><p>' + bits.join('<br>') + '</p>' +
          (c.recharge && c.recharge.length
            ? c.recharge.map((r) => '<button type="button" data-wp-act="spent" data-combatant="' + esc(cb.id) + '" data-name="' + esc(r.name) + '">Used ' + esc(r.name) + '</button>').join('')
            : ''),
      );
  }
  // Others who can still act between turns.
  const between = npcs(combat)
    .filter((o) => (!cb || o.id !== cb.id) && !o.isDefeated && (n.creatures[o.actorId] || {}).legendary)
    .map((o) => ({ o, left: legactLeft(o, n.creatures[o.actorId]) }))
    .filter((x) => x.left > 0);
  if (between.length)
    lines.push(
      '<p>' +
        between
          .map((x) => esc(x.o.name) + ' has ' + x.left + ' legendary action' + (x.left === 1 ? '' : 's') + ' <button type="button" data-wp-act="legact" data-combatant="' + esc(x.o.id) + '">Spend 1</button>')
          .join('<br>') +
        '</p>',
    );
  if (lines.length) await whisper(lines.join(''), 'Waypoint copilot');
  director.refresh();
}
const moraleSeen = {};
let moraleTimer = null;
function morale(combat) {
  if (!opt('copilot') || !combat) return;
  clearTimeout(moraleTimer);
  moraleTimer = setTimeout(() => {
    const seen = (moraleSeen[combat.id] = moraleSeen[combat.id] || {});
    const lines = [];
    const all = npcs(combat);
    let down = 0;
    for (const cb of all) {
      const hp = hpOf(cb.actor);
      if (!hp || !hp.max) continue;
      if (hp.value <= 0) {
        down++;
        if (!seen[cb.id + ':down']) {
          seen[cb.id + ':down'] = true;
          lines.push(esc(cb.name) + ' is down.');
        }
      } else if (hp.value <= hp.max / 2 && !seen[cb.id + ':bloodied']) {
        seen[cb.id + ':bloodied'] = true;
        lines.push(esc(cb.name) + ' is bloodied (' + hp.value + '/' + hp.max + ').');
      }
    }
    if (all.length >= 2 && down >= all.length / 2 && down < all.length && !seen.half) {
      seen.half = true;
      const n = fightNotes(combat);
      lines.push('<strong>Half of them are down.</strong> Do the rest run, give up or fight on?' + (n.exit ? ' <em>' + esc(n.exit) + '</em>' : ''));
    }
    if (lines.length) whisper('<p>' + lines.join('<br>') + '</p>', 'Waypoint copilot');
  }, 300);
}
async function fightOver(combat) {
  if (!combat) return;
  const n = fights[combat.id] || (notesGet().fights || {})[combat.id] || {};
  const foes = npcs(combat);
  const party = (combat.turns || []).filter((cb) => cb.actor && cb.actor.hasPlayerOwner).length || Number(n.party) || 0;
  const xpOf = (a) => Number(a && a.system && a.system.details && a.system.details.xp && a.system.details.xp.value) || 0;
  const beaten = foes.filter((cb) => cb.isDefeated || (hpOf(cb.actor) && hpOf(cb.actor).value <= 0));
  const xp = Number(n.xp) || beaten.reduce((t, cb) => t + xpOf(cb.actor), 0);
  if (opt('copilot') && combat.started && foes.length) {
    const each = party ? Math.floor(xp / party) : 0;
    await whisper(
      '<p><strong>Fight over.</strong> ' + beaten.length + ' of ' + foes.length + ' foes beaten.</p>' +
        (xp ? '<p>' + xp + ' XP' + (each ? ', ' + each + ' each for ' + party : '') + '.' + (dnd5e() && each ? ' [[/award ' + each + 'xp]]' : '') + '</p>' : '') +
        '<p>Loot? <code>/wp loot</code></p>',
      'Waypoint copilot',
    );
  }
  delete fights[combat.id];
  delete turns[combat.id];
  audio.fightEnd().catch(() => {});
  director.refresh();
}
async function groupInitiative(combat) {
  if (!combat.updateEmbeddedDocuments) return;
  const byActor = {};
  const updates = [];
  for (const cb of combat.turns || []) {
    if (!cb.actor || cb.actor.hasPlayerOwner || cb.initiative == null) continue;
    if (byActor[cb.actorId] === undefined) byActor[cb.actorId] = cb.initiative;
    else if (cb.initiative !== byActor[cb.actorId]) updates.push({ _id: cb.id, initiative: byActor[cb.actorId] });
  }
  if (updates.length) await combat.updateEmbeddedDocuments('Combatant', updates);
}
// A creature used a recharge ability: dnd5e says so after an activity (dnd5e 4) or an item (dnd5e 3) is used.
function used(item) {
  const combat = game.combat;
  if (!combat || !item || !item.actor) return;
  for (const cb of combat.turns || [])
    if (cb.actor === item.actor || (cb.actor && cb.actor.id === item.actor.id)) {
      charge[cb.id] = charge[cb.id] || {};
      if (charge[cb.id][item.name] !== undefined) charge[cb.id][item.name] = false;
    }
}

// ---- Where a fight's creatures go: the scene's spawn region, and on Foundry 14 the level the GM is looking at.
function spawnPoint(scene, fight) {
  const regions = list(scene && scene.regions);
  const tagged = regions.filter((r) => tagOf(r).tag === 'spawn');
  const r = tagged.find((x) => fight && tagOf(x).encounter === fight) || tagged[0];
  if (!r) return null;
  const s = (r.shapes || []).find((x) => !x.hole);
  if (!s) return null;
  if (s.type === 'rectangle') return { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  if (s.type === 'circle' || s.type === 'ellipse') return { x: s.x, y: s.y };
  if (s.type === 'polygon' && s.points && s.points.length >= 6) {
    let x = 0, y = 0;
    const n = s.points.length / 2;
    for (let i = 0; i < s.points.length; i += 2) {
      x += s.points[i];
      y += s.points[i + 1];
    }
    return { x: x / n, y: y / n };
  }
  return null;
}
function levelFor(scene) {
  const cls = CONFIG.Token && CONFIG.Token.documentClass;
  const fields = cls && cls.schema && cls.schema.fields;
  if (!fields || !fields.level || !scene || !scene.levels) return null;
  const viewing = globalThis.canvas && canvas.level && canvas.scene && canvas.scene.id === scene.id ? canvas.level : null;
  const lv = (viewing && (viewing.id || viewing)) || (scene.levels.contents && scene.levels.contents[0] && scene.levels.contents[0].id);
  return lv || null;
}

// ---- Tagged regions: a player's token walks in, the GM gets the prompt.
const regionTags = ['ambush', 'trap', 'secret', 'ambience', 'spawn'];
function rotate(p, c, deg) {
  if (!deg) return p;
  const a = (-deg * Math.PI) / 180;
  const dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
}
function inShape(s, p) {
  if (s.type === 'rectangle') {
    const c = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
    const q = rotate(p, c, s.rotation);
    return q.x >= s.x && q.x <= s.x + s.width && q.y >= s.y && q.y <= s.y + s.height;
  }
  if (s.type === 'circle') return (p.x - s.x) ** 2 + (p.y - s.y) ** 2 <= s.radius ** 2;
  if (s.type === 'ellipse') {
    const q = rotate(p, { x: s.x, y: s.y }, s.rotation);
    return ((q.x - s.x) / s.radiusX) ** 2 + ((q.y - s.y) / s.radiusY) ** 2 <= 1;
  }
  if (s.type === 'polygon') {
    const pts = s.points || [];
    let inside = false;
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  return false;
}
function inRegion(r, p) {
  const shapes = r.shapes || [];
  if (!shapes.length) return r.testPoint ? !!r.testPoint(p) : false;
  return shapes.some((s) => !s.hole && inShape(s, p)) && !shapes.some((s) => s.hole && inShape(s, p));
}
const inside = {};
async function regionEntered(r, tag, tok) {
  const scene = r.parent;
  const mine = tag;
  const where = esc(tok.name) + ' walked into <strong>' + esc(r.name || 'a region') + '</strong>.';
  const fire = () => notesSet({ regions: Object.assign({}, notesGet().regions, { [r.id]: Object.assign({}, tagOf(r), { fired: true }) }) });
  if (tag.tag === 'ambush') {
    const enc = table.brief && (table.brief.encounters || []).find((e) => e.id === tag.encounter);
    if (!(await confirm('Ambush', '<p>' + where + ' Start the ambush' + (enc ? ': ' + esc(enc.title) : '') + '?</p>'))) return;
    await fire();
    if (enc) queue({ type: 'want-fight', encounter: enc.id, scene: scene ? scene.id : '' });
    else whisper('<p>Ambush at ' + esc(r.name) + '. No Waypoint encounter is set for it, so start the fight yourself.</p>');
    return;
  }
  if (tag.tag === 'trap') {
    const save = tag.save || 'dex';
    if (!(await confirm('Trap', '<p>' + where + ' Spring the trap?</p>' + (mine.text ? '<p><em>' + esc(mine.text) + '</em></p>' : '') + (mine.dc ? '<p>DC ' + esc(mine.dc) + ' ' + esc(save) + '</p>' : '')))) return;
    await fire();
    audio.stinger('trap').catch(() => {});
    await say('<p><strong>A trap!</strong> ' + esc(tok.name) + ', roll a saving throw.' + (dnd5e() ? ' [[/save ' + esc(save) + ']]' : '') + '</p>');
    await whisper('<p>Trap at ' + esc(r.name) + (mine.dc ? ': DC ' + esc(mine.dc) : '') + '.' + (mine.text ? ' ' + esc(mine.text) : '') + '</p>');
    return;
  }
  if (tag.tag === 'secret') {
    if (mine.fired) return;
    await fire();
    return whisper('<p><strong>Secret:</strong> ' + where + (mine.text ? ' ' + esc(mine.text) : '') + (mine.dc ? ' (DC ' + esc(mine.dc) + ')' : '') + '</p>');
  }
  if (tag.tag === 'ambience' && tag.sound && tag.sound !== audio.ambience) {
    if (opt('autoAmbience')) return audio.play(tag.sound).catch(() => {});
    table.suggested = tag.sound;
    pill();
  }
}
function watchToken(tok, changed) {
  if (!opt('regions') || !changed || (changed.x === undefined && changed.y === undefined)) return;
  if (!tok.actor || !tok.actor.hasPlayerOwner) return;
  const scene = tok.parent;
  if (!scene || !scene.regions) return;
  const g = gridOf(scene);
  const p = { x: tok.x + ((tok.width || 1) * g) / 2, y: tok.y + ((tok.height || 1) * g) / 2 };
  for (const r of list(scene.regions)) {
    const tag = tagOf(r);
    if (!tag.tag || tag.tag === 'spawn') continue;
    const k = r.id + ':' + tok.id;
    const now = inRegion(r, p);
    const was = inside[k];
    inside[k] = now;
    if (!now || was) continue;
    if ((tag.tag === 'ambush' || tag.tag === 'trap') && tag.fired) continue;
    regionEntered(r, tag, tok).catch((e) => console.warn('Waypoint region: ' + e.message));
  }
}

// ---- World time.
const timeSteps = { '10m': 600, '1h': 3600, short: 3600, long: 28800, travel: 86400 };
async function advance(step) {
  const s = timeSteps[step] || Number(step) || 0;
  if (!s || !game.time || !game.time.advance) throw new Error('Foundry cannot move time on.');
  await game.time.advance(s);
}
function clockText() {
  const t = Math.max(0, Math.floor(Number(game.time && game.time.worldTime) || 0));
  const day = Math.floor(t / 86400) + 1;
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  return 'Day ' + day + ', ' + (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}
let timeTimer = null;
function timeMoved() {
  clearTimeout(timeTimer);
  timeTimer = setTimeout(() => queue({ type: 'time', worldTime: game.time ? game.time.worldTime : 0 }), 1000);
  director.refresh();
}

// ---- The session: started from the Director (or from Waypoint), with breaks, spotlight and a record at the end.
const session = {
  now() {
    try {
      const s = game.settings.get(ID, 'session');
      return s && s.started ? s : null;
    } catch (e) {
      return null;
    }
  },
  async save(s) {
    try {
      await game.settings.set(ID, 'session', s || {});
    } catch (e) {
      // An older loader: nothing kept.
    }
  },
  count(what, who, n) {
    const s = session.now();
    if (!s) return;
    s.stats[what] = (s.stats[what] || 0) + (n || 1);
    if (who) {
      const p = (s.stats.spotlight[who] = s.stats.spotlight[who] || { messages: 0, rolls: 0 });
      if (what === 'messages' || what === 'rolls') p[what] += n || 1;
    }
    session.dirty = true;
  },
  async start(fromWaypoint) {
    if (session.now()) return director.open('session');
    const b = table.brief;
    const s = {
      id: (b && b.session && b.session.id) || '',
      title: (b && b.session && b.session.title) || '',
      started: new Date().toISOString(),
      breakAt: Date.now(),
      warned: 0,
      stats: { messages: 0, rolls: 0, fights: 0, spotlight: {} },
    };
    await session.save(s);
    if (!fromWaypoint) queue({ type: 'session', action: 'start', session: s.id, started: s.started });
    audio.list().then(() => audio.stinger('session-start')).catch(() => {});
    // The campaign's maps load now, not when the party walks into them.
    const maps = game.scenes.contents.filter((x) => mapOf(x)).slice(0, 4);
    for (const x of maps) if (game.scenes.preload) game.scenes.preload(x.id).catch(() => {});
    director.open('session');
    pill();
  },
  async end(fromWaypoint) {
    const s = session.now();
    if (!s) return;
    if (!fromWaypoint && !(await confirm('End the session', '<p>End the session? Waypoint adds what happened at the table to its notes.</p>'))) return;
    const spotlight = Object.keys(s.stats.spotlight).map((name) => Object.assign({ name }, s.stats.spotlight[name]));
    queue({ type: 'session', action: 'end', session: s.id, started: s.started, ended: new Date().toISOString(), stats: Object.assign({}, s.stats, { spotlight }) });
    await session.save({});
    director.refresh();
    pill();
  },
  breakIn() {
    const s = session.now();
    const every = Number(opt('breakAfter')) || 0;
    if (!s || !every) return null;
    return (s.breakAt || Date.parse(s.started)) + every * 60000 - Date.now();
  },
  async takeBreak(minutes) {
    const s = session.now();
    const m = Math.max(1, Math.min(60, Number(minutes) || 10));
    if (s) {
      s.breakAt = Date.now() + m * 60000;
      s.warned = 0;
      await session.save(s);
    }
    audio.list().then(() => audio.stinger('break-chime')).catch(() => {});
    await say('<p><strong>Break.</strong> Back in ' + m + ' minutes.</p>', 'Waypoint');
    pill();
    director.refresh();
  },
};
// Everything said at the table, for the session's tally, a roll the GM asked for, and the crit sting.
function heard(msg) {
  const author = msg.author || msg.user || {};
  const who = author.isGM ? '' : author.name || (msg.speaker && msg.speaker.alias) || '';
  const rolls = (msg.rolls || []).length;
  if (session.now()) {
    session.count(rolls ? 'rolls' : 'messages', who, rolls || 1);
  }
  if (rolls && ask.now) tally(msg, who || (msg.speaker && msg.speaker.alias) || author.name || '');
  if (rolls && opt('crits') && !(msg.whisper || []).length) {
    const nat20 = (msg.rolls || []).some((r) => (r.dice || []).some((d) => d.faces === 20 && (d.results || []).some((x) => x.active !== false && x.result === 20)));
    if (nat20) audio.list().then(() => audio.stinger('crit')).catch(() => {});
  }
}

// ---- A roll for the whole table, with the DC kept for the GM.
const abilityNames = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const skillNames = {
  acr: 'Acrobatics', ani: 'Animal Handling', arc: 'Arcana', ath: 'Athletics', dec: 'Deception', his: 'History', ins: 'Insight', itm: 'Intimidation',
  inv: 'Investigation', med: 'Medicine', nat: 'Nature', prc: 'Perception', prf: 'Performance', per: 'Persuasion', rel: 'Religion', slt: 'Sleight of Hand',
  ste: 'Stealth', sur: 'Survival',
};
const ask = { now: null };
async function request(c) {
  const kind = c.kind === 'save' ? 'save' : c.kind === 'check' ? 'check' : 'skill';
  const id = String(c.id || (kind === 'skill' ? 'prc' : 'dex'));
  const names = kind === 'skill' ? skillNames : abilityNames;
  if (!names[id]) throw new Error('Foundry does not know "' + id + '".');
  const label = names[id] + (kind === 'save' ? ' saving throw' : ' check');
  const dc = Number(c.dc) || 0;
  ask.now = { kind, id, label, dc, at: Date.now(), results: {} };
  const enricher = dnd5e() ? ' [[/' + kind + ' ' + id + ']]' : '';
  await say('<p><strong>Everyone: ' + esc(label) + '.</strong>' + enricher + '</p>', c.alias || 'Waypoint');
  director.open('session');
  return { asked: label };
}
function tally(msg, who) {
  const a = ask.now;
  const r = (msg.flags && msg.flags.dnd5e && msg.flags.dnd5e.roll) || {};
  const flavor = plain(msg.flavor || '') + ' ' + plain(msg.content || '');
  const want = a.kind === 'skill' ? skillNames[a.id] : abilityNames[a.id];
  const type = String(r.type || '');
  const fits =
    (a.kind === 'skill' && type === 'skill' && r.skillId === a.id) ||
    (a.kind === 'save' && type === 'save' && r.abilityId === a.id) ||
    (a.kind === 'check' && (type === 'ability' || type === 'check') && r.abilityId === a.id) ||
    (!type && want && flavor.toLowerCase().indexOf(want.toLowerCase()) >= 0);
  if (!fits || !who || a.results[who]) return;
  a.results[who] = msg.rolls[0].total;
  director.refresh();
  const players = game.users.contents.filter((u) => !u.isGM && u.active).length;
  if (players && Object.keys(a.results).length >= players) closeAsk();
}
function closeAsk() {
  const a = ask.now;
  if (!a) return;
  ask.now = null;
  const rows = Object.keys(a.results).map((w) => esc(w) + ': ' + a.results[w] + (a.dc ? (a.results[w] >= a.dc ? ' ✔' : ' ✘') : ''));
  const passed = a.dc ? Object.values(a.results).filter((t) => t >= a.dc).length : 0;
  whisper(
    '<p><strong>' + esc(a.label) + (a.dc ? ' (DC ' + a.dc + ')' : '') + '</strong></p><p>' + (rows.join('<br>') || 'Nobody rolled.') + '</p>' +
      (a.dc && rows.length ? '<p>' + passed + ' of ' + rows.length + ' passed' + (passed * 2 >= rows.length ? ': the group succeeds.' : ': the group fails.') + '</p>' : ''),
    'Waypoint',
  );
  director.refresh();
}

// ---- Chat commands for the GM: /wp …, and the table markers (/ruling, /promise …) that go to Waypoint's session notes.
const markerCommands = { note: 'Important moment', moment: 'Important moment', newnpc: 'New NPC', promise: 'Promise', ruling: 'Ruling', followup: 'Follow up', loved: 'Loved this', heavy: 'Heavy moment' };
const helpText =
  '<p><strong>Waypoint commands</strong> (only you see the answers)</p><p>' +
  ['/wp — open the Director', '/wp npc [name] — who they are', '/wp rumour, /wp loot, /wp table [name] — roll one of the campaign\'s tables', '/wp clock [name] +1 — tick a clock',
    '/wp sound [id], /wp ambience [id|stop] — play from Waypoint\'s library', '/wp time +10m|+1h|short|long|travel', '/wp break [minutes]', '/wp next — next turn',
    '/wp fight [encounter] — run a Waypoint encounter here', '/wp ask [skill or ability] [DC] — a roll from everyone',
    '/note, /ruling, /promise, /newnpc, /followup, /loved, /heavy [text] — a marker in Waypoint\'s session notes'].map(esc).join('<br>') + '</p>';
const near = (items, words, name) => {
  const w = String(words || '').toLowerCase().trim();
  if (!w) return null;
  return items.find((x) => String(name(x)).toLowerCase() === w) || items.find((x) => String(name(x)).toLowerCase().indexOf(w) >= 0) || null;
};
async function rollTable(t) {
  const r = new Roll('1d' + t.sides);
  await r.evaluate();
  const i = (t.ranges || []).findIndex((x) => r.total >= x[0] && r.total <= x[1]);
  const entry = t.entries[i >= 0 ? i : 0] || '';
  return { total: r.total, entry };
}
async function command(name, rest) {
  if (markerCommands[name]) {
    queue({ type: 'mark', kind: markerCommands[name], text: rest });
    return whisper('<p>Marked for Waypoint: <strong>' + esc(markerCommands[name]) + '</strong>' + (rest ? ': ' + esc(rest) : '') + '</p>');
  }
  const m = /^(\S*)\s*([\s\S]*)$/.exec(rest);
  const sub = (m[1] || '').toLowerCase();
  const arg = (m[2] || '').trim();
  const b = table.brief;
  if (!sub) return director.open();
  if (sub === 'help') return whisper(helpText);
  if (sub === 'npc') {
    if (!b) throw new Error('Waypoint has not sent the campaign yet.');
    if (!arg) return whisper('<p><strong>NPCs this session:</strong> ' + esc(b.npcs || 'none listed') + '</p>');
    const ids = Object.keys(b.pages || {});
    const id = near(ids, arg, (x) => b.pages[x].title);
    if (!id) throw new Error('No page called "' + arg + '".');
    const p = b.pages[id];
    return whisper('<p><strong>' + esc(p.title) + '</strong> (' + esc(p.kind) + (p.dmOnly ? ', DM only' : '') + ')</p><p>' + esc(p.summary) + '</p>');
  }
  if (sub === 'rumour' || sub === 'rumor' || sub === 'loot' || sub === 'table') {
    if (!b) throw new Error('Waypoint has not sent the campaign yet.');
    const tables = b.tables || [];
    const want = sub === 'table' ? arg : sub === 'loot' ? 'loot' : 'rumo';
    let t = near(tables, want, (x) => x.title);
    if (!t && sub === 'loot') t = near(tables, 'treasure', (x) => x.title);
    if (!t) throw new Error(sub === 'table' ? 'No table called "' + arg + '".' : 'The campaign has no ' + (sub === 'loot' ? 'loot' : 'rumour') + ' table.');
    const r = await rollTable(t);
    return whisper('<p><strong>' + esc(t.title) + '</strong> (' + r.total + ')</p><p>' + esc(r.entry) + '</p>');
  }
  if (sub === 'clock') {
    if (!b) throw new Error('Waypoint has not sent the campaign yet.');
    const mm = /^(.*?)\s*([+-]\d+)?$/.exec(arg);
    const c = near(b.clocks || [], mm[1], (x) => x.label);
    if (!c) throw new Error('No clock called "' + mm[1] + '".');
    return tickClock(c, Number(mm[2] || 1));
  }
  if (sub === 'sound' || sub === 'ambience' || sub === 'music') {
    if (sub !== 'sound' && arg === 'stop') return audio.stop(sub === 'music' ? 'music' : 'ambience');
    const all = await audio.list();
    const s = all.find((x) => x.id === arg) || near(all, arg, (x) => x.title);
    if (!s) throw new Error('Waypoint has no sound "' + arg + '".');
    return audio.play(s.id);
  }
  if (sub === 'time') {
    const step = arg.replace(/^\+/, '');
    await advance(step);
    return whisper('<p>Time moves on: ' + esc(clockText()) + '.</p>');
  }
  if (sub === 'break') return session.takeBreak(Number(arg) || 10);
  if (sub === 'next') return handlers.turn({ action: 'next' });
  if (sub === 'recap') return director.open('session');
  if (sub === 'fight') {
    if (!b) throw new Error('Waypoint has not sent the campaign yet.');
    const e = near(b.encounters || [], arg, (x) => x.title) || (b.encounters || []).find((x) => x.here);
    if (!e) throw new Error('No encounter called "' + arg + '".');
    const scene = currentScene();
    queue({ type: 'want-fight', encounter: e.id, scene: scene ? scene.id : '' });
    return whisper('<p>Waypoint is sending <strong>' + esc(e.title) + '</strong>.</p>');
  }
  if (sub === 'ask') {
    const mm = /^(.*?)\s*(\d{1,2})?$/.exec(arg);
    const w = (mm[1] || '').toLowerCase().replace(/\s*(saving throw|save|check)$/, '');
    const isSave = /save|saving/.test((mm[1] || '').toLowerCase());
    const sk = Object.keys(skillNames).find((k) => skillNames[k].toLowerCase() === w || k === w);
    const ab = Object.keys(abilityNames).find((k) => abilityNames[k].toLowerCase() === w || k === w);
    if (!sk && !ab) throw new Error('Ask for a skill or an ability: /wp ask stealth 14');
    return request({ kind: sk && !isSave ? 'skill' : isSave ? 'save' : 'check', id: sk && !isSave ? sk : ab, dc: mm[2] });
  }
  throw new Error('Waypoint does not know "/wp ' + sub + '". Try /wp help.');
}
function tickClock(c, delta) {
  queue({ type: 'clock', kind: c.kind, id: c.id, delta });
  c.value = Math.max(0, c.max ? Math.min(c.max, c.value + delta) : c.value + delta);
  audio.list().then(() => audio.stinger('clock-tick')).catch(() => {});
  director.refresh();
}

// What a button in one of Waypoint's chat cards does (the GM's own whispers).
async function chatAct(d) {
  const combat = game.combat;
  const cb = combat && combat.combatants && combat.combatants.get ? combat.combatants.get(d.combatant) : null;
  if (d.wpAct === 'legact' && cb) {
    const n = fightNotes(combat).creatures[cb.actorId] || {};
    const left = legactLeft(cb, n);
    const r = cb.actor.system && cb.actor.system.resources && cb.actor.system.resources.legact;
    if (r && typeof r.value === 'number' && Number(r.max)) await cb.actor.update({ 'system.resources.legact.value': Math.max(0, r.value - 1) });
    else legact[cb.id] = Math.max(0, left - 1);
    ui.notifications.info(cb.name + ': ' + Math.max(0, left - 1) + ' legendary actions left.');
  }
  if (d.wpAct === 'spent' && cb) {
    charge[cb.id] = charge[cb.id] || {};
    charge[cb.id][d.name] = false;
    ui.notifications.info(cb.name + ': ' + d.name + ' spent. It rolls to recharge on its turn.');
  }
  director.refresh();
}
function bindCard(message, html) {
  if (!game.user.isGM) return;
  const el = html && html.querySelectorAll ? html : html && html[0];
  if (!el || !el.querySelectorAll) return;
  for (const b of el.querySelectorAll('[data-wp-act]'))
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      chatAct(b.dataset).catch((e) => ui.notifications.error('Waypoint: ' + e.message));
    });
}

// ---- Prep: what is missing on a scene before the players arrive.
function checkScene(scene) {
  if (!scene) return ['No scene is open.'];
  const out = [];
  const bg = gen() >= 14 ? list(scene.levels).some((l) => l.background && l.background.src) : scene.background && scene.background.src;
  if (!bg) out.push('The scene has no background image.');
  const tokens = list(scene.tokens);
  const noActor = tokens.filter((t) => !t.actor);
  if (noActor.length) out.push(noActor.length + ' token' + (noActor.length === 1 ? ' has' : 's have') + ' no actor: ' + noActor.slice(0, 5).map((t) => t.name).join(', ') + '.');
  const blank = tokens.filter((t) => /mystery-man|icons\/svg\/(mystery|cowled)/.test(String((t.texture && t.texture.src) || '')));
  if (blank.length) out.push(blank.length + ' token' + (blank.length === 1 ? '' : 's') + ' with no art: ' + blank.slice(0, 5).map((t) => t.name).join(', ') + '.');
  if (scene.tokenVision !== false && scene.walls && !list(scene.walls).length) out.push('No walls: tokens with vision see the whole map.');
  const dark = Number((scene.environment && scene.environment.darknessLevel) ?? scene.darkness ?? 0);
  if (dark >= 0.5 && scene.lights && !list(scene.lights).length) out.push('A dark scene with no lights.');
  const lost = list(scene.notes).filter((n) => n.entryId && !game.journal.get(n.entryId));
  if (lost.length) out.push(lost.length + ' map note' + (lost.length === 1 ? ' points' : 's point') + ' to a journal entry that is gone.');
  const hidden = tokens.filter((t) => t.hidden && t.actor && !t.actor.hasPlayerOwner).length;
  if (hidden) out.push(hidden + ' hidden token' + (hidden === 1 ? '' : 's') + ' waiting (fine if that is the plan).');
  return out;
}

// ---- The pill: the link at a glance, at the top of the screen. A click opens the Director.
function style() {
  const doc = globalThis.document;
  if (!doc || doc.getElementById('waypoint-style')) return;
  const s = doc.createElement('style');
  s.id = 'waypoint-style';
  s.textContent = [
    '#waypoint-pill{position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:70;font:600 12px/1.2 var(--font-primary,sans-serif);padding:4px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(20,20,24,.82);color:#eee;cursor:pointer;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:auto;height:auto;box-shadow:0 1px 4px rgba(0,0,0,.4)}',
    '#waypoint-pill::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle;background:#888}',
    '#waypoint-pill.wp-online::before{background:#3fb950}#waypoint-pill.wp-offline::before{background:#d29922}#waypoint-pill.wp-blocked::before{background:#f85149}#waypoint-pill.wp-due{border-color:#d29922}',
    '.wp-dir{display:flex;flex-direction:column;gap:8px;font-size:13px}.wp-dir nav{display:flex;flex-wrap:wrap;gap:4px}.wp-dir nav button{flex:1 1 auto;width:auto;padding:2px 6px;line-height:1.6}',
    '.wp-dir nav button.on{background:var(--color-warm-2,#c9593f);color:#fff}.wp-dir h3{margin:6px 0 2px;font-size:14px;border-bottom:1px solid rgba(128,128,128,.4)}',
    '.wp-dir .muted{opacity:.7}.wp-dir .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.wp-dir .row>button{width:auto;flex:0 0 auto;line-height:1.5;padding:0 8px}',
    '.wp-dir details{border:1px solid rgba(128,128,128,.35);border-radius:4px;padding:2px 6px;margin:2px 0}.wp-dir summary{cursor:pointer;font-weight:600}',
    '.wp-dir .dm{font-size:11px;padding:0 4px;border-radius:3px;background:rgba(200,80,60,.25)}.wp-dir .pips{letter-spacing:2px;font-family:monospace}',
    '.wp-dir blockquote{margin:4px 0;padding:4px 8px;border-left:3px solid rgba(128,128,128,.6);font-style:italic;white-space:pre-wrap}',
    '.wp-dir textarea{width:100%;min-height:90px}.wp-dir select,.wp-dir input[type=text],.wp-dir input[type=number]{width:auto;flex:1 1 80px}.wp-dir ul{margin:2px 0;padding-left:18px}',
  ].join('');
  doc.head.appendChild(s);
}
function pill() {
  const doc = globalThis.document;
  if (!doc || !doc.body) return;
  let el = doc.getElementById('waypoint-pill');
  if (!state.booted || !opt('pill')) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    style();
    el = doc.createElement('button');
    el.id = 'waypoint-pill';
    el.type = 'button';
    el.addEventListener('click', () => director.open(table.suggested ? 'sound' : undefined));
    doc.body.appendChild(el);
  }
  const s = !state.token ? 'unpaired' : state.online ? 'online' : state.reason === 'blocked' ? 'blocked' : 'offline';
  const bits = [s === 'online' ? 'Waypoint' : s === 'unpaired' ? 'Waypoint: not paired' : s === 'blocked' ? 'Waypoint: blocked by the browser' : 'Waypoint: offline'];
  if (s === 'online' && state.synced) bits.push('synced ' + ago(state.synced));
  const due = session.breakIn();
  if (due !== null) bits.push(due <= 0 ? 'break due' : 'break in ' + mins(due));
  if (table.suggested) {
    const sug = audio.find(table.suggested);
    bits.push('♪ ' + (sug ? sug.title : table.suggested) + '?');
  }
  el.className = 'wp-' + s + (due !== null && due <= 0 ? ' wp-due' : '');
  el.textContent = bits.join(' · ');
  el.title = s === 'blocked' ? offlineText() : 'Open the Waypoint Director (Alt+W)';
}
function tick() {
  pill();
  const s = session.now();
  const due = session.breakIn();
  if (s && due !== null && due <= 0 && !s.warned) {
    s.warned = Date.now();
    session.save(s);
    whisper('<p>' + mins(Date.now() - (s.breakAt || Date.parse(s.started))) + ' since the last break. Time for one? <code>/wp break</code></p>');
  }
  if (s && session.dirty) {
    session.dirty = false;
    session.save(s);
  }
}

// ---- The scene changed: follow it with the Director and the ambience.
function sceneChanged() {
  const scene = currentScene();
  const b = table.brief;
  if (!scene || !b) return director.refresh();
  const info = b.scenes && b.scenes[mapOf(scene)];
  let pick = info ? info.ambience : '';
  if (!pick && b.words) {
    const t = ' ' + String(scene.name || '').toLowerCase().replace(/[^a-z\s]+/g, ' ') + ' ';
    let most = 0;
    for (const id of Object.keys(b.words)) {
      const n = b.words[id].filter((w) => t.indexOf(' ' + w + ' ') >= 0).length;
      if (n > most) {
        most = n;
        pick = id;
      }
    }
  }
  if (pick && pick !== audio.ambience) {
    if (opt('autoAmbience')) audio.play(pick).catch((e) => console.warn('Waypoint ambience: ' + e.message));
    else table.suggested = pick;
  } else table.suggested = '';
  pill();
  director.refresh();
}
function setBrief(b) {
  const first = !table.brief;
  table.brief = b;
  table.briefAt = Date.now();
  if (first) sceneChanged();
  else director.refresh();
}

// ---- The Director: one window for the GM, with what Waypoint knows about now.
const tabs = [
  ['now', 'Now'],
  ['clocks', 'Clocks'],
  ['fight', 'Fight'],
  ['sound', 'Sound'],
  ['session', 'Session'],
  ['prep', 'Prep'],
];
const btn = (label, act, data, title) =>
  '<button type="button" data-wp="' + act + '"' +
  Object.keys(data || {}).map((k) => ' data-' + k + '="' + esc(data[k]) + '"').join('') +
  (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(label) + '</button>';
const para = (label, text) => (text ? '<p><strong>' + esc(label) + '</strong> ' + esc(text) + '</p>' : '');
const pips = (v, max) => {
  const m = Math.max(1, Math.min(12, max || v || 1));
  let s = '';
  for (let i = 0; i < m; i++) s += i < v ? '●' : '○';
  return '<span class="pips">' + s + '</span>' + (max > 12 ? ' ' + v + '/' + max : '');
};
const director = {
  app: null,
  tab: 'now',
  opened: {},
  cls() {
    if (director.klass) return director.klass;
    const api = foundry.applications && foundry.applications.api;
    if (!api || !api.ApplicationV2) return null;
    class Director extends api.ApplicationV2 {
      static DEFAULT_OPTIONS = {
        id: 'waypoint-director',
        classes: ['waypoint-director'],
        window: { title: 'Waypoint Director', icon: 'fa-solid fa-compass', resizable: true },
        position: { width: 440, height: 640 },
      };
      async _renderHTML() {
        const div = globalThis.document.createElement('div');
        div.className = 'wp-dir';
        div.innerHTML = director.html(director.tab);
        return div;
      }
      _replaceHTML(result, content) {
        const keep = content.scrollTop;
        content.replaceChildren(result);
        content.style.overflowY = 'auto';
        content.scrollTop = keep;
      }
      _onFirstRender() {
        style();
        const root = this.element;
        root.addEventListener('click', (ev) => {
          const el = ev.target.closest('[data-wp]');
          if (!el) return;
          ev.preventDefault();
          director.act(el.dataset.wp, el.dataset, root).catch((e) => ui.notifications.error('Waypoint: ' + e.message));
        });
        root.addEventListener('change', (ev) => {
          const el = ev.target.closest('[data-wp-opt]');
          if (el) setOpt(el.dataset.wpOpt, el.type === 'checkbox' ? el.checked : Number(el.value)).then(() => pill());
        });
        root.addEventListener('toggle', (ev) => {
          const el = ev.target;
          if (el && el.dataset && el.dataset.key) director.opened[el.dataset.key] = el.open;
        }, true);
      }
      _onClose() {
        director.app = null;
      }
    }
    director.klass = Director;
    return Director;
  },
  open(tab) {
    if (tab) director.tab = tab;
    const Cls = director.cls();
    if (!Cls) return ui.notifications.error('The Waypoint Director needs Foundry VTT 12 or newer.');
    if (!director.app) director.app = new Cls();
    if (!table.brief && state.online) queue({ type: 'want-brief' });
    director.app.render({ force: true });
    if (director.tab === 'sound') audio.list().then(() => director.refresh()).catch(() => {});
    return director.app;
  },
  refresh() {
    if (director.app && director.app.rendered) director.app.render();
  },
  details(keyName, summary, body, openByDefault) {
    const open = director.opened[keyName] === undefined ? openByDefault : director.opened[keyName];
    return '<details data-key="' + esc(keyName) + '"' + (open ? ' open' : '') + '><summary>' + summary + '</summary>' + body + '</details>';
  },
  html(tab) {
    const t = tabs.some((x) => x[0] === tab) ? tab : 'now';
    const nav = '<nav>' + tabs.map((x) => '<button type="button" data-wp="tab" data-tab="' + x[0] + '"' + (x[0] === t ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</nav>';
    let body = '';
    try {
      body = director[t]();
    } catch (e) {
      body = '<p>Something went wrong: ' + esc(e.message) + '</p>';
    }
    return nav + '<section class="wp-' + t + '">' + body + '</section>';
  },
  none() {
    return state.online
      ? '<p class="muted">Waypoint has not sent the campaign yet.</p><div class="row">' + btn('Ask Waypoint', 'brief') + '</div>'
      : '<p class="muted">Waypoint is not connected. Open Waypoint on this computer and turn on the live link.</p>';
  },
  now() {
    const b = table.brief;
    if (!b) return director.none();
    let h = '';
    if (b.session) h += '<h3>Session ' + esc(b.session.n) + ': ' + esc(b.session.title) + '</h3>';
    else h += '<h3>' + esc(b.campaign.name) + '</h3>';
    const scene = currentScene();
    const info = scene && b.scenes && b.scenes[mapOf(scene)];
    if (scene) {
      h += '<p><strong>Scene:</strong> ' + esc(scene.name) + (info ? '' : ' <span class="muted">(not from Waypoint)</span>') + '</p>';
      if (info && info.pins.length) {
        h += '<ul>';
        for (const p of info.pins) {
          const page = p.pageId && b.pages[p.pageId];
          let inner = (p.note ? '<p>' + esc(p.note) + '</p>' : '') + (page ? '<p>' + esc(page.summary) + '</p>' : '');
          const acts = [];
          if (page && entryFor(p.pageId)) acts.push(btn('Open', 'open-page', { page: p.pageId }));
          if (page && page.dmOnly) acts.push(btn('Reveal to players', 'reveal', { page: p.pageId }));
          if (acts.length) inner += '<div class="row">' + acts.join('') + '</div>';
          h += '<li>' + director.details('pin:' + p.label + p.pageId, esc(p.label) + (page && page.dmOnly ? ' <span class="dm">DM</span>' : ''), inner || '<p class="muted">No notes.</p>', false) + '</li>';
        }
        h += '</ul>';
      }
    }
    h += para('Pressure:', b.pressure) + para('NPCs:', b.npcs) + para('End on:', b.endOn);
    if (b.checklist && b.checklist.length) {
      const done = (notesGet().checks || {})[(b.session && b.session.id) || ''] || {};
      h += '<h3>Checklist</h3>' + b.checklist.map((c, i) => '<div class="row"><label><input type="checkbox" data-wp="check" data-i="' + i + '"' + (done[i] ? ' checked' : '') + '> ' + esc(c) + '</label></div>').join('');
    }
    if (b.plays && b.plays.length) {
      h += '<h3>Plays</h3>';
      for (const p of b.plays) {
        const inner =
          para('Why:', p.why) +
          (p.readAloud ? '<blockquote>' + esc(p.readAloud) + '</blockquote>' : '') +
          para('If they respond:', p.response) + para('Then:', p.consequence) + para('If not:', p.fallback) +
          (p.reasons && p.reasons.length ? '<p class="muted">' + esc(p.reasons.join(' · ')) + '</p>' : '') +
          '<div class="row">' + (p.readAloud ? btn('Narrate to players', 'narrate', { play: p.id }) : '') + btn('Whisper to me', 'whisper-play', { play: p.id }) + '</div>';
        h += director.details('play:' + p.id, esc(p.title) + ' <span class="muted">' + esc(p.style || '') + (p.possible === false ? ' · not yet possible' : '') + '</span>', inner, false);
      }
    }
    if (b.secrets && b.secrets.length) h += '<h3>Not revealed yet</h3><ul>' + b.secrets.map((s) => '<li>' + esc(s.title) + (s.revealAt ? ' <span class="muted">— ' + esc(s.revealAt) + '</span>' : '') + '</li>').join('') + '</ul>';
    if (b.state && b.state.length) h += '<h3>State of the world</h3><ul>' + b.state.map((s) => '<li>' + esc(s.label) + ': <strong>' + esc(s.value) + '</strong></li>').join('') + '</ul>';
    return h + '<p class="muted">From Waypoint, ' + ago(table.briefAt) + '. Only you see this.</p>';
  },
  clocks() {
    const b = table.brief;
    let h = '<h3>World time</h3><p>' + esc(clockText()) + '</p><div class="row">' +
      btn('+10 min', 'time', { step: '10m' }) + btn('Short rest', 'time', { step: 'short' }) + btn('Long rest', 'time', { step: 'long' }) + btn('A day of travel', 'time', { step: 'travel' }) + '</div>';
    if (!b) return h + director.none();
    if (!b.clocks.length) return h + '<p class="muted">The campaign has no clocks.</p>';
    let group = null;
    for (const c of b.clocks) {
      if (c.group !== group) {
        group = c.group;
        h += '<h3>' + esc(group || 'Clocks') + '</h3>';
      }
      h += '<div class="row"><span style="flex:1 1 auto">' + esc(c.label) + ' ' + pips(c.value, c.max) + '</span>' +
        btn('−', 'clock', { kind: c.kind, id: c.id, delta: -1 }, 'One tick back') + btn('+', 'clock', { kind: c.kind, id: c.id, delta: 1 }, 'One tick on') + '</div>';
      if (c.next) h += '<p class="muted">At ' + c.next.at + ': ' + esc(c.next.text) + '</p>';
      if (c.stakes) h += '<p class="muted">' + esc(c.stakes) + '</p>';
    }
    return h;
  },
  fight() {
    const b = table.brief;
    let h = '';
    const combat = game.combat;
    if (combat) {
      const n = fightNotes(combat);
      h += '<h3>' + esc(n.title || 'The fight') + (combat.started ? ' · round ' + combat.round : ' · not started') + '</h3>';
      if (n.tactics) h += para('Tactics:', n.tactics);
      if (n.exit) h += para('Way out:', n.exit);
      h += '<ul>';
      for (const cb of combat.turns || []) {
        const hp = hpOf(cb.actor);
        const c = n.creatures[cb.actorId] || {};
        const bits = [];
        if (hp) bits.push(hp.value + '/' + hp.max + ' HP');
        if (c.legendary) bits.push(legactLeft(cb, c) + '/' + c.legendary + ' legendary');
        for (const r of c.recharge || []) {
          const t = tracked(cb.actor, r.name);
          const ready = t !== null ? t : !charge[cb.id] || charge[cb.id][r.name] !== false;
          bits.push(r.name + (ready ? ' ready' : ' spent'));
        }
        const now = combat.combatant && combat.combatant.id === cb.id;
        h += '<li' + (cb.isDefeated ? ' class="muted"' : '') + '>' + (now ? '▶ ' : '') + esc(cb.name) + (cb.initiative != null ? ' (' + cb.initiative + ')' : '') + (bits.length ? ' <span class="muted">' + esc(bits.join(' · ')) + '</span>' : '') + '</li>';
      }
      h += '</ul><div class="row">' + (combat.started ? btn('◀ Back', 'turn', { action: 'previous' }) + btn('Next turn ▶', 'turn', { action: 'next' }) : btn('Start the fight', 'turn', { action: 'start' })) + btn('End the fight', 'turn', { action: 'end' }) + '</div>';
    }
    if (!b) return h + director.none();
    if (!b.encounters.length) return h + '<p class="muted">The campaign has no encounters.</p>';
    h += '<h3>Encounters</h3>';
    for (const e of b.encounters) {
      const inner =
        '<p>' + esc(e.creatures.map((x) => x.count + ' × ' + x.name + (x.cr ? ' (CR ' + x.cr + ')' : '')).join(', ')) + '</p>' +
        para('Tactics:', e.tactics) + para('Way out:', e.exit) + para('Scale it:', e.scale) +
        '<div class="row">' + btn('Run it here', 'fight', { id: e.id }, 'Waypoint sends the creatures to this scene, hidden, and starts the fight') + '</div>';
      h += director.details('enc:' + e.id, esc(e.title) + ' <span class="muted">' + esc(e.band || '') + (e.xp ? ' · ' + e.xp + ' XP' : '') + (e.here ? ' · this session' : '') + '</span>', inner, false);
    }
    return h;
  },
  sound() {
    const all = audio.catalog;
    if (!all) return state.online ? '<p class="muted">Loading Waypoint\'s sounds…</p>' : director.none();
    let h = '<div class="row"><label><input type="checkbox" data-wp-opt="autoAmbience"' + (opt('autoAmbience') ? ' checked' : '') + '> Change the ambience with the scene</label></div>' +
      '<div class="row"><label>Volume <input type="range" min="0" max="1" step="0.05" value="' + esc(opt('volume')) + '" data-wp-opt="volume"></label></div>' +
      '<div class="row">' + btn('Stop ambience', 'stop', { kind: 'ambience' }) + btn('Stop music', 'stop', { kind: 'music' }) + '</div>';
    if (table.suggested) {
      const s = audio.find(table.suggested);
      h += '<p><strong>For this scene:</strong> ' + esc(s ? s.title : table.suggested) + ' ' + btn('Play it', 'play', { id: table.suggested }) + '</p>';
    }
    const groups = [['ambience', 'Ambience (loops)'], ['music', 'Music (loops)'], ['stinger', 'Stingers (once, for everyone)']];
    for (const g of groups) {
      h += '<h3>' + g[1] + '</h3>';
      for (const s of all.filter((x) => x.kind === g[0]))
        h += '<div class="row"><span style="flex:1 1 auto">' + (audio[s.kind] === s.id ? '♪ ' : '') + esc(s.title) + '</span>' + btn('▶', 'play', { id: s.id }, 'Play for everyone') + btn('🎧', 'preview', { id: s.id }, 'Hear it yourself first') + '</div>';
    }
    return h;
  },
  session() {
    const b = table.brief;
    const s = session.now();
    let h = '';
    if (!s) h += '<p>' + (b && b.session ? 'Next up: session ' + esc(b.session.n) + ', ' + esc(b.session.title) + '.' : 'No session running.') + '</p><div class="row">' + btn('Start the session', 'session-start') + '</div>';
    else {
      const due = session.breakIn();
      h += '<h3>Playing for ' + mins(Date.now() - Date.parse(s.started)) + '</h3>' +
        '<p>' + (due === null ? '' : due <= 0 ? '<strong>A break is due.</strong> ' : 'Next break in ' + mins(due) + '. ') + s.stats.fights + ' fights, ' + s.stats.rolls + ' rolls, ' + s.stats.messages + ' messages.</p>' +
        '<div class="row">' + btn('Break (10 min)', 'break', { min: 10 }) + btn('End the session', 'session-end') + '</div>';
      const spot = Object.keys(s.stats.spotlight).map((name) => ({ name, n: s.stats.spotlight[name].messages + s.stats.spotlight[name].rolls }));
      const players = game.users.contents.filter((u) => !u.isGM);
      for (const u of players) if (u.active && !spot.some((x) => x.name === u.name)) spot.push({ name: u.name, n: 0 });
      spot.sort((x, y) => y.n - x.n);
      if (spot.length) h += '<h3>Spotlight</h3><ul>' + spot.map((x, i) => '<li>' + esc(x.name) + ': ' + x.n + (i === spot.length - 1 && spot.length > 1 ? ' <span class="dm">quietest</span>' : '') + '</li>').join('') + '</ul>';
    }
    const users = game.users.contents.filter((u) => !u.isGM);
    if (users.length) h += '<h3>At the table</h3><p>' + users.map((u) => (u.active ? '● ' : '○ ') + esc(u.name)).join(' &nbsp; ') + '</p>';
    h += '<h3>Ask everyone for a roll</h3>';
    if (ask.now) {
      const a = ask.now;
      h += '<p><strong>' + esc(a.label) + (a.dc ? ' (DC ' + a.dc + ', only you see it)' : '') + '</strong></p><ul>' +
        (Object.keys(a.results).map((w) => '<li>' + esc(w) + ': ' + a.results[w] + (a.dc ? (a.results[w] >= a.dc ? ' ✔' : ' ✘') : '') + '</li>').join('') || '<li class="muted">Waiting…</li>') +
        '</ul><div class="row">' + btn('Done', 'ask-close') + '</div>';
    } else {
      const opts = Object.keys(skillNames).map((k) => '<option value="skill:' + k + '">' + skillNames[k] + '</option>').join('') +
        Object.keys(abilityNames).map((k) => '<option value="save:' + k + '">' + abilityNames[k] + ' save</option>').join('') +
        Object.keys(abilityNames).map((k) => '<option value="check:' + k + '">' + abilityNames[k] + ' check</option>').join('');
      h += '<div class="row"><select name="wp-ask">' + opts + '</select><input type="number" name="wp-dc" min="1" max="40" placeholder="DC (hidden)">' + btn('Ask', 'ask') + '</div>';
    }
    h += '<h3>Mark a moment for Waypoint</h3><div class="row"><select name="wp-mark">' + ((b && b.markers) || Object.values(markerCommands).filter((v, i, a) => a.indexOf(v) === i)).map((k) => '<option>' + esc(k) + '</option>').join('') +
      '</select><input type="text" name="wp-mark-text" placeholder="What happened">' + btn('Mark', 'mark') + '</div>';
    if (b && b.recap) h += '<h3>Last time</h3><textarea name="wp-recap">' + esc(b.recap) + '</textarea><div class="row">' + btn('Post the recap to players', 'recap') + '</div>';
    return h;
  },
  prep() {
    const scene = currentScene();
    const b = table.brief;
    let h = '<h3>This scene</h3>';
    const issues = checkScene(scene);
    h += issues.length ? '<ul>' + issues.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p>Nothing missing.</p>';
    h += '<div class="row">' + btn('Preload Waypoint\'s maps', 'preload', {}, 'Players load them now, not when you switch') + '</div>';
    const regions = list(scene && scene.regions);
    if (scene && scene.regions) {
      h += '<h3>Regions</h3>';
      h += '<p class="muted">' + (regions.length ? '' : 'Draw a region on the scene (Regions layer), then tag it here. ') + 'Tag an ambush, a trap, a secret, ambience or where a fight\'s creatures appear. Tags stay in this browser, so players cannot find them.</p>';
      for (const r of regions) {
        const tag = tagOf(r);
        const m = tag;
        const sel = (name, options, value) => '<select name="' + name + '">' + options.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === value ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
        const inner =
          '<div class="row">' + sel('tag-' + r.id, [['', 'Not tagged']].concat(regionTags.map((x) => [x, x[0].toUpperCase() + x.slice(1)])), tag.tag || '') +
          (b && b.encounters.length ? sel('enc-' + r.id, [['', 'No encounter']].concat(b.encounters.map((e) => [e.id, e.title])), tag.encounter || '') : '') + '</div>' +
          '<div class="row">' + sel('save-' + r.id, Object.keys(abilityNames).map((k) => [k, abilityNames[k] + ' save']), tag.save || 'dex') +
          '<input type="number" name="dc-' + r.id + '" placeholder="DC" value="' + esc(m.dc || '') + '">' +
          sel('sound-' + r.id, [['', 'No ambience']].concat((audio.catalog || []).filter((s) => s.kind === 'ambience').map((s) => [s.id, s.title])), tag.sound || '') + '</div>' +
          '<div class="row"><input type="text" name="text-' + r.id + '" placeholder="What the GM is told (only you see it)" value="' + esc(m.text || '') + '"></div>' +
          '<div class="row">' + btn('Save', 'region', { id: r.id }) + (m.fired ? btn('Arm it again', 'region-rearm', { id: r.id }) : '') + '</div>';
        h += director.details('region:' + r.id, esc(r.name || 'Region') + (tag.tag ? ' <span class="muted">' + esc(tag.tag) + (m.fired ? ', sprung' : '') + '</span>' : ''), inner, false);
      }
    }
    const box = (name, label) => '<div class="row"><label><input type="checkbox" data-wp-opt="' + name + '"' + (opt(name) ? ' checked' : '') + '> ' + esc(label) + '</label></div>';
    h += '<h3>Options (this browser)</h3>' +
      box('pill', 'Show the Waypoint pill at the top') + box('copilot', 'Combat copilot whispers') + box('music', 'Fight music') + box('crits', 'A sting on a natural 20') +
      box('groupInit', 'Creatures of a kind share initiative') + box('reuse', 'Use the world\'s own actors for rules-library creatures') + box('regions', 'Watch tagged regions') +
      '<div class="row"><label>Break every <input type="number" min="0" max="300" data-wp-opt="breakAfter" value="' + esc(opt('breakAfter')) + '"> minutes (0: never)</label></div>';
    return h + '<p class="muted">Waypoint Bridge ' + esc(VERSION) + (state.from === 'waypoint' ? ', kept up to date by Waypoint' : '') + '.</p>';
  },
  input(root, name) {
    const el = root && root.querySelector ? root.querySelector('[name="' + name + '"]') : null;
    return el ? el.value : '';
  },
  async act(name, d, root) {
    const b = table.brief;
    const play = () => b && (b.plays || []).find((p) => p.id === d.play);
    if (name === 'tab') {
      director.tab = d.tab;
      if (d.tab === 'sound' || d.tab === 'prep') audio.list().then(() => director.refresh()).catch(() => {});
    } else if (name === 'brief') queue({ type: 'want-brief' });
    else if (name === 'open-page') {
      const e = entryFor(d.page);
      if (e) e.sheet.render(true);
    } else if (name === 'reveal') {
      const p = b && b.pages[d.page];
      if (!p || !(await confirm('Reveal to players', '<p>Show <strong>' + esc(p.title) + '</strong> to the players? Waypoint marks it as known to the party and shows it to everyone.</p>'))) return;
      queue({ type: 'reveal', pageId: d.page });
      p.dmOnly = false;
    } else if (name === 'narrate') {
      const p = play();
      if (!p || !(await confirm('Narrate to players', '<p>Post this to everyone?</p><blockquote>' + esc(p.readAloud) + '</blockquote>'))) return;
      await say('<div class="waypoint-narration"><p>' + esc(p.readAloud).replace(/\n+/g, '</p><p>') + '</p></div>', 'Narrator');
    } else if (name === 'whisper-play') {
      const p = play();
      if (p) await whisper('<p><strong>' + esc(p.title) + '</strong></p>' + para('Why:', p.why) + (p.readAloud ? '<blockquote>' + esc(p.readAloud) + '</blockquote>' : '') + para('If they respond:', p.response) + para('If not:', p.fallback));
    } else if (name === 'check') {
      const id = (b && b.session && b.session.id) || '';
      const checks = Object.assign({}, notesGet().checks);
      checks[id] = Object.assign({}, checks[id], { [d.i]: !(checks[id] || {})[d.i] });
      await notesSet({ checks });
    } else if (name === 'clock') {
      const c = b && b.clocks.find((x) => x.id === d.id && x.kind === d.kind);
      if (c) tickClock(c, Number(d.delta) || 0);
    } else if (name === 'time') await advance(d.step);
    else if (name === 'fight') {
      const scene = currentScene();
      queue({ type: 'want-fight', encounter: d.id, scene: scene ? scene.id : '' });
      ui.notifications.info('Waypoint is sending the creatures.');
    } else if (name === 'turn') {
      if (d.action === 'end' && !(await confirm('End the fight', '<p>End the fight and clear the combat tracker?</p>'))) return;
      await handlers.turn({ action: d.action });
    } else if (name === 'play') await audio.play(d.id);
    else if (name === 'preview') await audio.preview(d.id);
    else if (name === 'stop') await audio.stop(d.kind);
    else if (name === 'session-start') await session.start(false);
    else if (name === 'session-end') await session.end(false);
    else if (name === 'break') await session.takeBreak(Number(d.min) || 10);
    else if (name === 'ask') {
      const v = director.input(root, 'wp-ask').split(':');
      await request({ kind: v[0], id: v[1], dc: director.input(root, 'wp-dc') });
    } else if (name === 'ask-close') closeAsk();
    else if (name === 'mark') {
      const kind = director.input(root, 'wp-mark');
      const text = director.input(root, 'wp-mark-text');
      queue({ type: 'mark', kind, text });
      ui.notifications.info('Marked for Waypoint: ' + kind + '.');
    } else if (name === 'recap') {
      const text = director.input(root, 'wp-recap');
      if (!text.trim() || !(await confirm('Post the recap', '<p>Post this recap to everyone?</p><blockquote>' + esc(text) + '</blockquote>'))) return;
      await say('<h3>Last time…</h3><p>' + esc(text).replace(/\n+/g, '</p><p>') + '</p>', 'Waypoint');
    } else if (name === 'preload') {
      const maps = game.scenes.contents.filter((x) => mapOf(x));
      for (const x of maps) if (game.scenes.preload) await game.scenes.preload(x.id, true).catch(() => {});
      ui.notifications.info('Waypoint: ' + maps.length + ' map' + (maps.length === 1 ? '' : 's') + ' preloaded for everyone.');
    } else if (name === 'region' || name === 'region-rearm') {
      const scene = currentScene();
      const r = scene && scene.regions && scene.regions.get(d.id);
      if (!r) throw new Error('That region is not on the scene any more.');
      const all = Object.assign({}, notesGet().regions);
      if (name === 'region-rearm') all[r.id] = Object.assign({}, all[r.id], { fired: false });
      else {
        const tag = director.input(root, 'tag-' + r.id);
        if (!tag) delete all[r.id];
        else
          all[r.id] = {
            tag,
            encounter: director.input(root, 'enc-' + r.id),
            save: director.input(root, 'save-' + r.id),
            sound: director.input(root, 'sound-' + r.id),
            text: director.input(root, 'text-' + r.id),
            dc: director.input(root, 'dc-' + r.id),
            fired: false,
          };
      }
      await notesSet({ regions: all });
    }
    director.refresh();
  },
};

const table = {
  brief: null,
  briefAt: 0,
  suggested: '',
  audio,
  director,
  session,
  ask,
  actorNotes,
  spawnPoint,
  levelFor,
  remember,
  groupInitiative,
  setBrief,
  request,
  heard,
  fightBegan,
  turn,
  fightOver,
  morale,
  sceneChanged,
  tick,
  command,
  checkScene,
  inRegion,
  watchToken,
  listen() {
    Hooks.on('chatMessage', (log, text) => {
      if (!game.user || !game.user.isGM) return;
      const m = /^\/(wp|note|moment|newnpc|promise|ruling|followup|loved|heavy)(?:\s+([\s\S]*))?$/i.exec(String(text || '').trim());
      if (!m) return;
      command(m[1].toLowerCase(), (m[2] || '').trim()).catch((e) => ui.notifications.error('Waypoint: ' + e.message));
      return false;
    });
    Hooks.on(gen() >= 13 ? 'renderChatMessageHTML' : 'renderChatMessage', bindCard);
    Hooks.on('updateToken', watchToken);
    Hooks.on('updateWorldTime', timeMoved);
    Hooks.on('dnd5e.postUseActivity', (activity) => used(activity && activity.item));
    Hooks.on('dnd5e.useItem', used);
  },
};
`;
