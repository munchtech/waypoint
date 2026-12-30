import { useState } from 'react';

// Which screen runs the game: the Play screen, or the Run screen it replaces, for a DM who wants that one back. Kept on
// this computer.
export type RunScreen = 'play' | 'classic';
const KEY = 'waypoint-run-screen';
export function useRunScreen(): [RunScreen, (screen: RunScreen) => void] {
  const [screen, setScreen] = useState<RunScreen>(() => {
    try {
      return localStorage.getItem(KEY) === 'classic' ? 'classic' : 'play';
    } catch {
      return 'play';
    }
  });
  return [
    screen,
    (next) => {
      setScreen(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {}
    },
  ];
}

// What takes the middle of the Play screen over by the desk's own tabs, so Ctrl K, a fight and the way back find it as
// they always did; '' is the scene.
export const rooms: Record<string, string> = {
  Combat: 'Tonight’s fights',
  Paths: 'Tonight’s cards',
  'Table log': 'Everything recorded',
  'Quick help': 'Quick help',
};
export const roomOf = (desk: { tab: string; helpOpen: boolean }) =>
  desk.helpOpen ? 'Quick help' : desk.tab in rooms ? desk.tab : '';
// Something opened over the scene on the Play screen. A choice, a fact and a note are named by their place on their
// scene's page.
export type PlayPage =
  | { kind: 'card'; id: string; sessionId?: string }
  | { kind: 'choice'; scene: string; group: number; item: number }
  | { kind: 'fact'; scene: string; at: number }
  | { kind: 'note'; scene: string; at: number }
  // Somebody made up at the table, by their wiki page.
  | { kind: 'person'; id: string }
  | { kind: 'notes' | 'nearby' | 'last-time' | 'end' };
// `over` is the room (a desk tab, or Quick help) it was opened from: it shows while that room does, so a card opened
// during a fight closes back to the fight. `from` and `top` are what was pressed and how far the page was scrolled.
type Opened = { page: PlayPage; over: string; from: string; top: number };

// Where the DM is on the Play screen: the scene being read ahead, and what is open over it. The desk keeps it, so a look
// at another part of Waypoint comes back to the same place.
export function usePlayPlace(sessionId: string) {
  const [place, setPlace] = useState({ sessionId, look: '', opened: [] as Opened[] }),
    here = place.sessionId === sessionId ? place : { sessionId, look: '', opened: [] as Opened[] },
    // What was opened from a room that has closed since is gone with it.
    open = (over: string) =>
      here.opened.slice(0, here.opened.findLastIndex((o) => o.over === over) + 1);
  return {
    // The scene being read; '' is the one the table is in.
    look: here.look,
    lookAt: (scene: string) => setPlace({ sessionId, look: scene, opened: [] }),
    pageOver: (over: string): PlayPage | undefined => open(over).at(-1)?.page,
    openPage: (page: PlayPage, over: string, from = '', top = 0) =>
      setPlace({ ...here, opened: [...open(over), { page, over, from, top }].slice(-12) }),
    // Closes the last page opened, and says what had been pressed to open it.
    closePage: (over: string) => {
      const last = open(over).at(-1);
      setPlace({ ...here, opened: open(over).slice(0, -1) });
      return last;
    },
  };
}
export type PlayPlace = ReturnType<typeof usePlayPlace>;
