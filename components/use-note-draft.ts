import { useState } from 'react';

// The notes being written in Session journal. They are kept on this computer until they are saved, so looking something
// up in the wiki halfway through does not lose them.
type NoteDraft = { title: string; text: string; sessionId: string };
const started = (n: NoteDraft) => !!(n.title.trim() || n.text.trim());
function kept(key: string): NoteDraft | null {
  try {
    const n = JSON.parse(localStorage.getItem(key) || 'null') as NoteDraft | null;
    return n && [n.title, n.text, n.sessionId].every((v) => typeof v === 'string') ? n : null;
  } catch {
    return null;
  }
}
export function useNoteDraft(campaignId: string, sessionId: string) {
  const key = 'waypoint-note-draft:' + campaignId;
  const [note, setNote] = useState<NoteDraft>(
    () => kept(key) || { title: '', text: '', sessionId },
  );
  // Until something is written, the notes are for the session that is open.
  const [openSession, setOpenSession] = useState(sessionId);
  if (openSession !== sessionId) {
    setOpenSession(sessionId);
    if (!started(note)) setNote({ ...note, sessionId });
  }
  function change(patch: Partial<NoteDraft>) {
    const next = { ...note, ...patch };
    setNote(next);
    try {
      if (started(next)) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {
      // Without room to keep them, the notes last as long as this page does.
    }
  }
  return [note, change] as const;
}
