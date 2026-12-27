import { useEffect, useState } from 'react';
import { type Campaign, type Session, uid, campaignsProblem } from '../lib/campaign';
import { exampleCampaign } from '../lib/example-campaign';
import { HeldPictures } from '../lib/pictures';
import { SaveQueue } from '../lib/save-queue';
import { appFetch } from '../lib/transport';

type SaveSnapshot = { campaigns: Campaign[]; active: string; sessionId: string };
type StoreReply = { keepsPictures?: boolean };

// The campaign state store: the campaigns, which campaign and session are open, loading them on start, saving changes,
// and the save status the shell shows. `onError` must keep one identity (a state setter), because the load runs once.
export function useCampaignStore(onError: (message: string) => void) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([exampleCampaign]);
  const [active, setActive] = useState('demo');
  const [sessionId, setSessionId] = useState('session-demo');
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lastSave, setLastSave] = useState<{ snapshot: SaveSnapshot; failed: boolean } | null>(
    null,
  );
  // Edits are saved once typing pauses, so a burst of keystrokes is one write. Only a failure of the newest write is
  // reported: an older one is replaced by the write after it. A save leaves out the map pictures the store already has,
  // and goes again with all of them if the store finds one missing.
  const [held] = useState(() => new HeldPictures());
  const [saves] = useState(
    () =>
      new SaveQueue<SaveSnapshot>(
        async (snapshot) => {
          const send = (body: SaveSnapshot) =>
            appFetch('/api/campaigns', {
              method: 'POST',
              body: JSON.stringify({ version: 2, ...body }),
            });
          let r = await send(held.leaveOut(snapshot));
          if (r.status === 409) r = await send(snapshot);
          if (!r.ok) throw new Error('Save failed');
          if (((await r.json()) as StoreReply | null)?.keepsPictures) held.hold(snapshot);
        },
        (snapshot, failed, latest) => {
          setLastSave({ snapshot, failed });
          if (failed && latest)
            onError('Could not save your campaign. Export a backup before closing.');
        },
        typeof window === 'undefined' ? undefined : window.waypoint?.saveDelay,
      ),
  );
  // Save status is derived from the last finished write: it counts only when it saved exactly what is on screen now.
  const finishedSave =
    lastSave &&
    lastSave.snapshot.campaigns === campaigns &&
    lastSave.snapshot.active === active &&
    lastSave.snapshot.sessionId === sessionId
      ? lastSave
      : null;
  const saving = ready && !finishedSave,
    autoSaved = loadFailed ? false : !ready || (!!finishedSave && !finishedSave.failed);
  const campaign = campaigns.find((c) => c.id === active) || campaigns[0];
  const session =
    campaign.sessions.find((s) => s.id === sessionId) ||
    campaign.sessions[campaign.sessions.length - 1];
  useEffect(() => {
    (async () => {
      try {
        const r = await appFetch('/api/campaigns');
        if (!r.ok)
          throw new Error(
            'Campaign file could not be loaded. Restore a backup from app data before continuing.',
          );
        const saved = (await r.json()) as (SaveSnapshot & StoreReply) | null;
        if (saved) {
          const problem = campaignsProblem(saved.campaigns);
          if (problem)
            throw new Error(
              `Saved data is invalid (${problem}). Import a valid backup before making changes.`,
            );
          const snapshot = {
            campaigns: saved.campaigns,
            active: saved.active || saved.campaigns[0].id,
            sessionId: saved.sessionId || '',
          };
          if (saved.keepsPictures) held.hold(snapshot);
          setCampaigns(snapshot.campaigns);
          setActive(snapshot.active);
          setSessionId(snapshot.sessionId);
          // What was just read is saved already.
          setLastSave({ snapshot, failed: false });
        }
        setReady(true);
      } catch (e) {
        onError(e instanceof Error ? e.message : 'Could not load your campaigns.');
        setLoadFailed(true);
      }
    })();
  }, [onError, held]);
  useEffect(() => {
    if (ready) saves.push({ campaigns, active, sessionId });
  }, [campaigns, active, sessionId, ready, saves]);
  // Closing the window writes whatever is still waiting first.
  useEffect(() => window.waypoint?.onFlush?.(() => saves.flush()), [saves]);
  // Saves are announced once the writing has settled rather than after each keystroke.
  const [saveAnnouncement, setSaveAnnouncement] = useState('');
  useEffect(() => {
    if (!ready || (!saving && !autoSaved)) return;
    const timer = setTimeout(
      () => setSaveAnnouncement(saving ? '' : 'All changes saved'),
      saving ? 0 : 1200,
    );
    return () => clearTimeout(timer);
  }, [ready, saving, autoSaved]);
  useEffect(() => {
    if (!ready) return;
    const guard = (event: BeforeUnloadEvent) => {
      if (!saves.unsaved) return;
      void saves.flush();
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [ready, saves]);
  const update = (fn: (c: Campaign) => Campaign) =>
    setCampaigns((cs) => cs.map((c) => (c.id === campaign.id ? fn(c) : c)));
  const updateSession = (fn: (s: Session) => Session) =>
    update((c) => ({ ...c, sessions: c.sessions.map((s) => (s.id === session.id ? fn(s) : s)) }));
  // Backups and restore points are added as copies, so existing campaigns are never replaced.
  function addCopies(data: { campaigns?: unknown } | null, label: string) {
    const list = data?.campaigns;
    const problem = campaignsProblem(list);
    if (problem) throw new Error(`This is not a valid Waypoint backup (${problem}).`);
    const restored: Campaign[] = (list as Campaign[]).map((c) => ({
      ...c,
      id: uid(),
      name: c.name + ' (' + label + ')',
    }));
    setCampaigns((cs) => [...cs, ...restored]);
    setActive(restored[0].id);
    setSessionId(restored[0].sessions[0]?.id || '');
    setReady(true);
    return restored.length;
  }
  return {
    campaigns,
    setCampaigns,
    active,
    setActive,
    sessionId,
    setSessionId,
    ready,
    campaign,
    session,
    saving,
    autoSaved,
    saveAnnouncement,
    update,
    updateSession,
    addCopies,
  };
}
