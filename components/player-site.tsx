'use client';
import { useEffect, useState } from 'react';
import { Globe, Send, Pencil, Undo2, FolderOpen, RefreshCw, X, Plus } from 'lucide-react';
import { uid, type Campaign, type Session } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { appFetch, isDesktop } from '../lib/transport';
import { plainPreview } from '../lib/plain-text';
import { count } from '../lib/plural';
import { wikiKinds, type PlayerEntry } from '../lib/playbook-schema';
import { sessionTag } from '../lib/playbook';
import {
  entryStatus,
  knownUnsent,
  pageDraft,
  publishSite,
  sendEntry,
  sentEntries,
  takeDown,
  type WikiDraft,
} from '../lib/player-site';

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
  if (!isDesktop()) {
    notify(
      count(drafts.length, 'entry', 'entries') +
        ' on the wiki list. Open the desktop app to write site.html.',
    );
    return;
  }
  try {
    const r = await publishSite(next, appFetch);
    notify(
      count(drafts.length, 'entry', 'entries') +
        ' sent to the wiki.' +
        (r.saved
          ? ' site.html is updated; upload it when you’re ready.'
          : ' site.html wasn’t saved: choose where to keep it in Player handouts.'),
    );
  } catch (e) {
    fail(e instanceof Error ? e.message : 'site.html could not be written.');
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
  if (!isDesktop()) {
    notify('“' + draft.title + '” is on the wiki list. Open the desktop app to write site.html.');
    return;
  }
  try {
    const r = await publishSite(next, appFetch);
    notify(
      r.saved
        ? '“' + draft.title + '” is on the wiki. site.html is updated; upload it when you’re ready.'
        : '“' +
            draft.title +
            '” is on the wiki list. site.html wasn’t saved: choose where to keep it in Player handouts.',
    );
  } catch (e) {
    fail(e instanceof Error ? e.message : 'site.html could not be written.');
  }
}

// The Player site panel: what is public, what is ready to send, and where site.html is kept.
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
    index = campaign.sessions.findIndex((s) => s.id === session.id);
  const [draft, setDraft] = useState<WikiDraft | null>(seed || null),
    [where, setWhere] = useState(''),
    [busy, setBusy] = useState(false);
  // A page sent from the DM wiki opens here as the draft; the seed is cleared once it has been taken.
  useEffect(() => {
    if (seed) onSeedUsed?.();
  }, [seed, onSeedUsed]);
  useEffect(() => {
    if (!isDesktop()) return;
    let live = true;
    void appFetch('/api/site/where', { method: 'GET' })
      .then((r) => r.json() as Promise<{ path?: string }>)
      .then((d) => {
        if (live) setWhere(d.path || '');
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [busy]);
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
      notify(r.saved ? 'site.html written to ' + r.path + '.' : 'site.html wasn’t saved.');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'site.html could not be written.');
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string, title: string) {
    const next = takeDown(campaign, id);
    update(() => next);
    if (isDesktop()) {
      try {
        await publishSite(next, appFetch);
        notify('“' + title + '” is off the wiki. site.html is updated.');
      } catch (e) {
        fail(e instanceof Error ? e.message : 'site.html could not be written.');
      }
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
            One file, <strong>site.html</strong>:{' '}
            {pb?.site
              ? 'your handouts, the map, and the wiki entries you send.'
              : 'a wiki of the people, places and secrets you choose to share.'}{' '}
            Players see nothing until you press <strong>Send to wiki</strong>, and they see exactly
            the text you sent. Upload the file whenever you like.
          </p>
        </div>
        {isDesktop() && (
          <div className="heading-actions">
            <button className="button" disabled={busy} onClick={() => void rewrite(false)}>
              <RefreshCw size={14} />
              Write site.html now
            </button>
            <button className="text-button" disabled={busy} onClick={() => void rewrite(true)}>
              <FolderOpen size={13} />
              Change where it’s saved
            </button>
          </div>
        )}
      </div>
      {where && <p className="tiny muted">Saved to {where}</p>}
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
      {later.length > 0 && (
        <details className="wiki-later">
          <summary>Coming later ({later.length})</summary>
          <ul className="wiki-list">{later.map((e) => row(e, false))}</ul>
        </details>
      )}
    </section>
  );
}
