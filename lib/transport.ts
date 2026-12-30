type NativeReply = { status: number; body: unknown };
declare global {
  interface Window {
    waypoint?: {
      request: (path: string, method: string, body?: string) => Promise<NativeReply>;
      cancel: () => Promise<void>;
      onProgress?: (listener: (label: string) => void) => () => void;
      // Before the window closes, the main process asks the page to write waiting edits. Returns the function that
      // removes the flush.
      onFlush?: (flush: () => Promise<void>) => () => void;
      // Where a file the DM picked is on this computer.
      pathOf?: (file: File) => string;
      // How long saves wait for edits to pause, in ms. The test harnesses set 0.
      saveDelay?: number;
    };
  }
}
// A request to the main process. The reply arrives already decoded, so `json` hands back the body as it came.
export async function appFetch(path: string, options: { method?: string; body?: string } = {}) {
  if (!window.waypoint) throw new Error('Waypoint could not reach its desktop app.');
  const reply = await window.waypoint.request(path, options.method || 'GET', options.body);
  return {
    ok: reply.status >= 200 && reply.status < 300,
    status: reply.status,
    json: async (): ReturnType<Response['json']> => reply.body,
  };
}
