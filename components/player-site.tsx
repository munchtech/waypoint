'use client';
import { useEffect, useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  Globe,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { uid, type Campaign, type Session } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { appFetch } from '../lib/transport';
import { plainPreview } from '../lib/plain-text';
import { count } from '../lib/plural';
import { wikiKinds, type PlayerEntry } from '../lib/playbook-schema';
import { sessionTag } from '../lib/playbook';
import {
  entryStatus,
  knownUnsent,
  openSite,
  pageDraft,
  partyList,
  publishSite,
  sendEntry,
  sendRecap,
  sentEntries,
  sentRecaps,
  setSiteExtras,
  siteExtras,
  siteWhere,
  takeDown,
  takeRecapDown,
  type WikiDraft,
} from '../lib/player-site';
import type { SitePage } from '../lib/memory';

type Notify = {
  update: (fn: (c: Campaign) => Campaign) => void;
  notify: (m: string) => void;
  fail: (m: string) => void;
};
// Sends an entry and rewrites site.html. Players only ever see what was sent, word for word.
export const asDraft = (e: PlayerEntry): WikiDraft => ({
  id: e.id,
  title: e.title,
  kind: e.kind,
  body: e.body,
});
// Sends several prepared entries at once and rewrites site.html once (the player site's Send all, and the wrap-up's).
export async function sendManyToWiki(
  campaign: Campaign,
  drafts: WikiDraft[],
  sessionId: string,
  { update, notify, fail }: Notify,
) {
  const next = drafts.reduce((c, d) => sendEntry(c, d, sessionId), campaign);
  update(() => next);
  try {
    const r = await publishSite(next, appFetch);
    notify(
      count(drafts.length, 'entry', 'entries') +
        ' sent to the wiki.' +
        (r.saved
          ? ' The player site is updated; share it when you’re ready.'
          : ' The site file isn’t saved yet: press Write the site now on the Player site to choose where it goes.'),
    );
  } catch (e) {
    fail(e instanceof Error ? e.message : 'The player site could not be written.');
  }
}
export async function sendToWiki(
  campaign: Campaign,
  draft: WikiDraft,
  sessionId: string,
  { update, notify, fail }: Notify,
) {
  const next = sendEntry(campaign, draft, sessionId);
  update(() => next);
  try {
    const r = await publishSite(next, appFetch);
    notify(
      r.saved
        ? '“' +
            draft.title +
            '” is on the wiki. The player site is updated; share it when you’re ready.'
        : '“' +
            draft.title +
            '” is on the wiki list. The site file isn’t saved yet: press Write the site now on the Player site to choose where it goes.',
    );
  } catch (e) {
    fail(e instanceof Error ? e.message : 'The player site could not be written.');
  }
}

// Puts the recap of a night on the site, in the story so far, or takes it down again.
export async function putRecap(
  campaign: Campaign,
  sessionId: string,
  text: string | null,
  { update, notify, fail }: Notify,
) {
  const change = (c: Campaign) =>
    text === null ? takeRecapDown(c, sessionId) : sendRecap(c, sessionId, text);
  update(change);
  try {
    const r = await publishSite(change(campaign), appFetch);
    notify(
      text === null
        ? 'The recap is off the player site.'
        : r.saved
          ? 'The recap is in “The story so far” on the player site. Share it when you’re ready.'
          : 'The recap is ready for the player site. The site file isn’t saved yet: press Write the site now on the Player site to choose where it goes.',
    );
  } catch (e) {
    fail(e instanceof Error ? e.message : 'The player site could not be written.');
  }
}

// Pages a DM often wants on a player site, offered as starting points. The hint shows until they write their own text.
const starterPages = [
  ['The setting', 'Where the story takes place, what everyone there knows, and what life is like.'],
  [
    'House rules',
    'Rules you play differently, optional rules you use, and what to expect at the table.',
  ],
  [
    'When we play',
    'Day and time, where you meet or the call link, and how to say you can’t make it.',
  ],
  [
    'Making a character',
    'Starting level, how to get ability scores, which books are allowed, and what a new character should know.',
  ],
] as const;
// The Player site panel: what is public, what is ready to send, and where this campaign's site file is kept.
export default function PlayerSite({
  campaign,
  session,
  update,
  notify,
  fail,
  seed,
  onSeedUsed,
}: Notify & {
  campaign: Campaign;
  session: Session;
  seed?: WikiDraft | null;
  onSeedUsed?: () => void;
}) {
  const pb = memoryOf(campaign).playbook,
    sent = sentEntries(campaign),
    recaps = sentRecaps(campaign),
    index = campaign.sessions.findIndex((s) => s.id === session.id);
  const [draft, setDraft] = useState<WikiDraft | null>(seed || null),
    [where, setWhere] = useState(''),
    [busy, setBusy] = useState(false),
    extras = siteExtras(campaign),
    [intro, setIntro] = useState(extras.intro || ''),
    [editing, setEditing] = useState<(SitePage & { hint?: string }) | null>(null);
  const cid = campaign.id,
    cname = campaign.name;
  // A page sent from the DM wiki opens here as the draft; the seed is cleared once it has been taken.
  useEffect(() => {
    if (seed) onSeedUsed?.();
  }, [seed, onSeedUsed]);
  useEffect(() => {
    let live = true;
    void siteWhere({ id: cid, name: cname }, appFetch)
      .then((p) => {
        if (live) setWhere(p);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // Asked again after each write and when the DM switches campaign; each campaign has its own file.
  }, [busy, cid, cname]);
  // The welcome box follows the campaign the DM switches to.
  const [introFor, setIntroFor] = useState(cid);
  if (introFor !== cid) {
    setIntroFor(cid);
    setIntro(extras.intro || '');
    setEditing(null);
  }
  const prepared = pb?.playerWiki || [],
    status = (e: PlayerEntry) => entryStatus(campaign, e, index);
  // A sent entry whose prepared text has since changed (an update pack reworded it) can be re-sent with the new text.
  const newer = (e: { id: string; body: string; title: string }) => {
    const p = prepared.find((x) => x.id === e.id);
    return p && (p.body.trim() !== e.body.trim() || p.title.trim() !== e.title.trim()) ? p : null;
  };
  const due = prepared.filter((e) => status(e) === 'due'),
    later = prepared.filter((e) => status(e) === 'later' || status(e) === 'waiting');
  // A campaign with no prepared entries (no pack, or a pack without a player wiki) offers its own wiki pages the party knows.
  const own = !prepared.length,
    fromWiki = own ? knownUnsent(campaign) : [];
  // A prepared entry that went out before its session was played: worth a second look.
  const early = (id: string) => {
    const p = prepared.find((e) => e.id === id),
      at = p?.revealAt ? campaign.sessions.findIndex((s) => s.id === p.revealAt) : -1;
    return at >= 0 && (at > index || (at === index && !campaign.sessions[at].done))
      ? p!.revealAt!
      : '';
  };
  const when = (e: PlayerEntry) =>
    (e.revealAt ? 'After ' + sessionTag(campaign, e.revealAt) : 'Before Session 1') +
    (e.when?.length && status(e) === 'waiting' ? ' · once the world state allows' : '');
  async function send(d: WikiDraft) {
    setBusy(true);
    try {
      await sendToWiki(campaign, d, session.id, { update, notify, fail });
      setDraft(null);
    } finally {
      setBusy(false);
    }
  }
  // Sends every ready entry at once (useful at session zero) and writes site.html once.
  async function sendAll() {
    setBusy(true);
    try {
      const drafts = own ? fromWiki.map(pageDraft) : due.map(asDraft);
      await sendManyToWiki(campaign, drafts, session.id, { update, notify, fail });
    } finally {
      setBusy(false);
    }
  }
  async function rewrite(choose: boolean) {
    setBusy(true);
    try {
      const r = await publishSite(campaign, appFetch, choose);
      notify(r.saved ? 'Player site written to ' + r.path + '.' : 'The player site wasn’t saved.');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'The player site could not be written.');
    } finally {
      setBusy(false);
    }
  }
  // Saves the welcome, a page or the party setting, and rewrites the site file when it already has a place.
  async function saveExtras(change: Parameters<typeof setSiteExtras>[1], done: string) {
    const next = setSiteExtras(campaign, change);
    update(() => next);
    if (!where) {
      notify(done + ' Write the site to put it in the file.');
      return;
    }
    setBusy(true);
    try {
      await publishSite(next, appFetch);
      notify(done + ' The player site is updated.');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'The player site could not be written.');
    } finally {
      setBusy(false);
    }
  }
  const pages = extras.pages || [];
  function savePage(p: SitePage) {
    const page = { id: p.id, title: p.title.trim(), body: p.body.trim() };
    const list = pages.some((x) => x.id === p.id)
      ? pages.map((x) => (x.id === p.id ? page : x))
      : [...pages, page];
    setEditing(null);
    void saveExtras({ pages: list }, '“' + page.title + '” saved.');
  }
  async function open(reveal: boolean) {
    try {
      await openSite({ id: cid, name: cname }, appFetch, reveal);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'The player site could not be opened.');
    }
  }
  async function remove(id: string, title: string) {
    const next = takeDown(campaign, id);
    update(() => next);
    try {
      await publishSite(next, appFetch);
      notify('“' + title + '” is off the wiki. The player site is updated.');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'The player site could not be written.');
    }
  }
  async function removeRecap(id: string) {
    setBusy(true);
    try {
      await putRecap(campaign, id, null, { update, notify, fail });
    } finally {
      setBusy(false);
    }
  }
  const row = (e: PlayerEntry, ready: boolean) => (
    <li key={e.id}>
      <div>
        <strong>{e.title}</strong>
        <small>
          {e.kind} · {when(e)}
        </small>
        <p>{plainPreview(e.body, 160)}</p>
      </div>
      {ready && (
        <div className="row-actions">
          <button
            className="button small primary"
            disabled={busy}
            onClick={() => void send(asDraft(e))}
          >
            <Send size={13} />
            Send to wiki
          </button>
          <button className="text-button" onClick={() => setDraft(asDraft(e))}>
            <Pencil size={13} />
            Edit first
          </button>
        </div>
      )}
    </li>
  );
  return (
    <section className="paper player-site" aria-labelledby="player-site-title">
      <div className="section-title">
        <div>
          <span className="eyebrow">THE PLAYERS’ WEBSITE</span>
          <h2 id="player-site-title">
            <Globe size={18} />
            Player site
          </h2>
          <p>
            One web page your players can open anywhere:{' '}
            {pb?.site
              ? 'your handouts, the map, and the wiki entries you send.'
              : 'your welcome, pages you write, and the people and places you choose to share.'}{' '}
            Players see nothing until you press <strong>Send to wiki</strong>, and they see exactly
            the text you sent.
          </p>
        </div>
        <div className="heading-actions">
          <button className="button" disabled={busy} onClick={() => void rewrite(false)}>
            <RefreshCw size={14} />
            Write the site now
          </button>
          {where && (
            <>
              <button className="text-button" onClick={() => void open(false)}>
                <ExternalLink size={13} />
                Open in browser
              </button>
              <button className="text-button" onClick={() => void open(true)}>
                <FolderOpen size={13} />
                Show in folder
              </button>
              <button className="text-button" disabled={busy} onClick={() => void rewrite(true)}>
                Change where it’s saved
              </button>
            </>
          )}
        </div>
      </div>
      {where && <p className="tiny muted">Saved to {where}</p>}
      <details className="site-share" open={!where}>
        <summary>How your players get it</summary>
        <ol>
          <li>
            <strong>Send the file.</strong> It is a whole website in one file. Email it or post it
            in your group chat, and players open it in any web browser, even offline. Send it again
            after you add to it.
          </li>
          <li>
            <strong>Or give them a link.</strong> Upload the file to a free web host such as
            Neocities or Netlify, named index.html so the link opens straight to it. Upload it again
            after each update; the link stays the same.
          </li>
        </ol>
        <p className="tiny muted">
          The file holds only what you sent to the wiki and wrote for the site. Nothing else from
          your campaign is in it.
        </p>
      </details>
      {draft && (
        <div className="wiki-draft">
          <h3>Check it before it goes out</h3>
          <p className="tiny muted">
            Players will read exactly this. Take out anything they shouldn’t know yet.
          </p>
          <div className="ledger-form">
            <label className="wide">
              Title
              <input
                value={draft.title}
                maxLength={200}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Kind
              <select
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as WikiDraft['kind'] })}
              >
                {wikiKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Text (plain paragraphs, **bold**, *italic*, “- ” lists)
            <textarea
              rows={8}
              maxLength={6000}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
          </label>
          <div className="modal-actions">
            <button className="button" onClick={() => setDraft(null)}>
              <X size={14} />
              Cancel
            </button>
            <button
              className="button primary"
              disabled={busy || !draft.title.trim() || !draft.body.trim()}
              onClick={() => void send(draft)}
            >
              <Send size={14} />
              Send to wiki
            </button>
          </div>
        </div>
      )}
      <div className="ready-head">
        <h3>
          {own ? 'From your wiki' : 'Ready to send'}{' '}
          <small className="muted">
            {own ? count(fromWiki.length, 'page', 'pages') : count(due.length, 'entry', 'entries')}
          </small>
        </h3>
        <div className="ready-actions">
          {(own ? fromWiki : due).length > 1 && (
            <button className="button small" disabled={busy} onClick={() => void sendAll()}>
              <Send size={13} />
              Send all {(own ? fromWiki : due).length}
            </button>
          )}
          <button
            className="text-button"
            disabled={!!draft}
            onClick={() => setDraft({ id: 'own-' + uid(), title: '', kind: 'Lore', body: '' })}
          >
            <Plus size={13} />
            Write an entry
          </button>
        </div>
      </div>
      {own ? (
        fromWiki.length ? (
          <ul className="wiki-list">
            {fromWiki.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{p.title}</strong>
                  <small>
                    {pageDraft(p).kind} · {p.status} in your wiki
                  </small>
                  <p>{plainPreview(p.body, 160)}</p>
                </div>
                <div className="row-actions">
                  <button
                    className="button small primary"
                    disabled={busy}
                    onClick={() => void send(pageDraft(p))}
                  >
                    <Send size={13} />
                    Send to wiki
                  </button>
                  <button className="text-button" onClick={() => setDraft(pageDraft(p))}>
                    <Pencil size={13} />
                    Edit first
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tiny muted">
            {sent.length
              ? 'Every page the party knows is on the site.'
              : 'No wiki pages are marked “Party knows” yet.'}{' '}
            Mark a page “Party knows” in the World wiki and it appears here, or write an entry.
          </p>
        )
      ) : due.length ? (
        <ul className="wiki-list">{due.map((e) => row(e, true))}</ul>
      ) : (
        <p className="tiny muted">
          Nothing waiting. Entries become ready when you reach the session they belong to.
        </p>
      )}
      <h3>
        On the wiki now <small className="muted">{count(sent.length, 'entry', 'entries')}</small>
      </h3>
      {sent.length ? (
        <ul className="wiki-list">
          {sent.map((e) => (
            <li key={e.id}>
              <div>
                <strong>{e.title}</strong>
                <small>
                  {e.kind} · sent in {sessionTag(campaign, e.sessionId)}
                </small>
                {early(e.id) && (
                  <small className="sent-early">
                    Sent early: meant for after {sessionTag(campaign, early(e.id))}. Take it down if
                    the party hasn’t got there yet.
                  </small>
                )}
                <p>{plainPreview(e.body, 160)}</p>
                {newer(e) && (
                  <small className="sent-early">The campaign has newer text for this entry.</small>
                )}
              </div>
              <div className="row-actions">
                {newer(e) && (
                  <button
                    className="button small primary"
                    disabled={busy}
                    onClick={() => {
                      const p = newer(e)!;
                      void send({ id: p.id, title: p.title, kind: p.kind, body: p.body });
                    }}
                  >
                    Send the new text
                  </button>
                )}
                <button
                  className="text-button"
                  onClick={() => setDraft({ id: e.id, title: e.title, kind: e.kind, body: e.body })}
                >
                  <Pencil size={13} />
                  Edit
                </button>
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => void remove(e.id, e.title)}
                >
                  <Undo2 size={13} />
                  Take down
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="tiny muted">Nothing public yet.</p>
      )}
      {recaps.length > 0 && (
        <section className="site-story" aria-labelledby="site-story-title">
          <h3 id="site-story-title">
            The story so far{' '}
            <small className="muted">{count(recaps.length, 'session', 'sessions')}</small>
          </h3>
          <p className="tiny muted">
            The recaps you put here at Wrap up. To change one, open that session’s Wrap up and send
            it again.
          </p>
          <ul className="wiki-list">
            {recaps.map((r) => (
              <li key={r.sessionId}>
                <div>
                  <strong>{r.title}</strong>
                  <p>{plainPreview(r.body, 160)}</p>
                </div>
                <div className="row-actions">
                  <button
                    className="text-button"
                    disabled={busy}
                    aria-label={'Take down: ' + r.title}
                    onClick={() => void removeRecap(r.sessionId)}
                  >
                    <Undo2 size={13} />
                    Take down
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="site-own" aria-labelledby="site-own-title">
        <h3 id="site-own-title">
          Your pages <small className="muted">{count(pages.length, 'page', 'pages')}</small>
        </h3>
        <p className="tiny muted">
          A welcome for the home page and pages of your own. Players read them exactly as written.
        </p>
        <label>
          Welcome on the home page
          <textarea
            rows={3}
            maxLength={2000}
            value={intro}
            placeholder="Where the campaign is set, when you play, and what to read first."
            onChange={(e) => setIntro(e.target.value)}
          />
        </label>
        {intro.trim() !== (extras.intro || '').trim() && (
          <button
            className="button small"
            disabled={busy}
            onClick={() => void saveExtras({ intro: intro.trim() }, 'Welcome saved.')}
          >
            Save welcome
          </button>
        )}
        {pages.length > 0 && (
          <ul className="wiki-list">
            {pages.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{p.title}</strong>
                  <p>{plainPreview(p.body, 160)}</p>
                </div>
                <div className="row-actions">
                  <button className="text-button" onClick={() => setEditing(p)}>
                    <Pencil size={13} />
                    Edit
                  </button>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      void saveExtras(
                        { pages: pages.filter((x) => x.id !== p.id) },
                        '“' + p.title + '” removed.',
                      )
                    }
                  >
                    <Trash2 size={13} />
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {editing ? (
          <div className="wiki-draft">
            <label>
              Page title
              <input
                value={editing.title}
                maxLength={120}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </label>
            <label>
              Text (plain paragraphs, **bold**, *italic*, “- ” lists)
              <textarea
                rows={8}
                maxLength={8000}
                value={editing.body}
                placeholder={editing.hint}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              />
            </label>
            <div className="modal-actions">
              <button className="button" onClick={() => setEditing(null)}>
                <X size={14} />
                Cancel
              </button>
              <button
                className="button primary"
                disabled={busy || !editing.title.trim() || !editing.body.trim()}
                onClick={() => savePage(editing)}
              >
                Save page
              </button>
            </div>
          </div>
        ) : (
          pages.length < 12 && (
            <div className="site-own-add">
              <span className="tiny muted">Add a page:</span>
              <div className="chips">
                {starterPages
                  .filter(([t]) => !pages.some((p) => p.title === t))
                  .map(([t, hint]) => (
                    <button
                      key={t}
                      onClick={() => setEditing({ id: uid(), title: t, body: '', hint })}
                    >
                      {t}
                    </button>
                  ))}
                <button onClick={() => setEditing({ id: uid(), title: '', body: '' })}>
                  <Plus size={11} /> Blank page
                </button>
              </div>
            </div>
          )
        )}
        <label className="check-label">
          <input
            type="checkbox"
            checked={!!extras.party}
            disabled={busy}
            onChange={(e) =>
              void saveExtras(
                { party: e.target.checked },
                e.target.checked ? 'The party is on the site.' : 'The party is off the site.',
              )
            }
          />
          <span>
            List the party on the site{' '}
            <small className="muted">
              {partyList(campaign).length
                ? 'names, players and levels only'
                : 'add your characters in Party & preferences first'}
            </small>
          </span>
        </label>
      </section>
      {later.length > 0 && (
        <details className="wiki-later">
          <summary>Coming later ({later.length})</summary>
          <ul className="wiki-list">{later.map((e) => row(e, false))}</ul>
        </details>
      )}
    </section>
  );
}
