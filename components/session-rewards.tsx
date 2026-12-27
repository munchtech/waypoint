'use client';
import { useState } from 'react';
import { Send } from 'lucide-react';
import type { Campaign, Session } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { foundryDo } from '../lib/foundry-live';
import {
  inspireParty,
  markSent,
  rewardCommand,
  rewardEmpty,
  rewardHints,
  rewardRows,
  setReward,
  splitGold,
  type Reward,
  type RewardPatch,
} from '../lib/rewards';
import { useFoundryWorld } from './foundry-live';

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Wrap up: what each character got tonight (gold, items, Heroic Inspiration), with the lines of tonight's cards that
// hand something out beside it, and one button that puts it on the Foundry sheets (lib/rewards).
export default function SessionRewards({
  campaign,
  session,
  update,
  notify,
  fail,
}: {
  campaign: Campaign;
  session: Session;
  update: (fn: (c: Campaign) => Campaign) => void;
  notify?: (m: string) => void;
  fail?: (m: string) => void;
}) {
  const { pairing, online } = useFoundryWorld(campaign);
  const [sending, setSending] = useState(false),
    [pot, setPot] = useState(''),
    [shared, setShared] = useState('');
  const rows = rewardRows(campaign, session.id),
    hints = rewardHints(campaign, session),
    toSend = rows.filter((r) => !r.sent && !rewardEmpty(r));
  const change = (r: Reward, patch: RewardPatch) =>
    update((c) => setReward(c, session.id, { id: r.character, name: r.name }, patch));
  const total = Math.trunc(Number(pot) || 0),
    party = memoryOf(campaign).roster?.length || 0;
  function split() {
    const { each, left } = splitGold(campaign, session.id, total);
    if (each) update((c) => splitGold(c, session.id, total).campaign);
    setShared(
      (each ? each + ' gp each' : 'Too little to split') +
        (left ? ', ' + left + ' gp left over.' : '.'),
    );
    if (each) setPot('');
  }
  async function send() {
    if (!pairing) return;
    setSending(true);
    try {
      const [answer] = await foundryDo(pairing.id, [rewardCommand(rows)]);
      const done = (answer.done || []) as { name: string; missing?: boolean }[],
        sent = toSend.filter((_, i) => done[i] && !done[i].missing).map((r) => r.name),
        missing = done.filter((d) => d.missing).map((d) => d.name);
      if (sent.length) update((c) => markSent(c, session.id, sent, new Date().toISOString()));
      if (missing.length)
        fail?.('Foundry has no character sheet named ' + missing.join(', ') + '.');
      else notify?.('On the Foundry sheets: ' + sent.join(', ') + '.');
    } catch (e) {
      fail?.((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="session-rewards" role="group" aria-label="What they got">
      <h3>What they got</h3>
      {hints.length > 0 && (
        <div className="reward-hints">
          <p className="tiny muted">From the cards you recorded tonight:</p>
          <ul>
            {hints.map((h) => (
              <li key={h.text}>
                <strong>{h.play}</strong> {h.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {rows.length ? (
        <>
          {party > 1 && !rows.some((r) => r.sent) && (
            <form
              className="reward-share"
              onSubmit={(e) => {
                e.preventDefault();
                split();
              }}
            >
              <label>
                Gold for the party
                <input
                  type="number"
                  step={1}
                  min={1}
                  max={1000000}
                  value={pot}
                  placeholder="0"
                  onChange={(e) => {
                    setPot(e.target.value);
                    setShared('');
                  }}
                />
              </label>
              <button className="button small" disabled={total < 1}>
                Split between {party}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  update((c) => inspireParty(c, session.id));
                  setShared('Everyone has Heroic Inspiration.');
                }}
              >
                Inspiration for everyone
              </button>
              <small className="muted" role="status">
                {shared}
              </small>
            </form>
          )}
          <table className="reward-table">
            <thead>
              <tr>
                <th scope="col">Character</th>
                <th scope="col">Gold</th>
                <th scope="col">Items</th>
                <th scope="col">Heroic Inspiration</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.character}>
                  <th scope="row">{r.name}</th>
                  <td>
                    <input
                      type="number"
                      step={1}
                      aria-label={'Gold for ' + r.name}
                      disabled={!!r.sent || sending}
                      value={r.gp || ''}
                      placeholder="0"
                      onChange={(e) => change(r, { gp: Math.trunc(Number(e.target.value) || 0) })}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={'Items for ' + r.name}
                      disabled={!!r.sent || sending}
                      maxLength={600}
                      value={r.items}
                      placeholder="Potion of healing, the ferryman’s oar"
                      onChange={(e) => change(r, { items: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      aria-label={'Heroic Inspiration for ' + r.name}
                      disabled={!!r.sent || sending}
                      value={r.inspiration}
                      onChange={(e) =>
                        change(r, { inspiration: e.target.value as Reward['inspiration'] })
                      }
                    >
                      <option value="">No change</option>
                      <option value="Gained">Gained</option>
                      <option value="Used">Used</option>
                    </select>
                    {r.sent && <small className="muted"> On the sheet since {clock(r.sent)}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="tiny muted">
            A minus spends gold. Separate items with commas. It shows in next session’s recap.
          </p>
          {pairing && (
            <span className="reward-send">
              <button
                className="button small"
                disabled={!online || sending || !toSend.length}
                onClick={() => void send()}
              >
                <Send size={13} />
                {sending ? 'Updating…' : 'Update the Foundry sheets'}
              </button>
              <small className="muted">
                {!online
                  ? 'Open the world in Foundry to update the sheets.'
                  : toSend.length
                    ? 'Adds the gold and items, and ticks or clears Heroic Inspiration. Once sent, change it in Foundry.'
                    : rows.some((r) => r.sent)
                      ? 'Everything here is on the sheets.'
                      : 'Fill in a row first.'}
              </small>
            </span>
          )}
        </>
      ) : (
        <p className="tiny muted">
          Add your party in Campaign › Party &amp; preferences, or bring it in from Foundry, to note
          each character’s gold, items and Heroic Inspiration here.
        </p>
      )}
    </div>
  );
}
