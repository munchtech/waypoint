const { contextBridge, ipcRenderer, webUtils } = require('electron');
// Before the window closes, the main process asks the page to write the edits still waiting to be saved.
let flush = null;
ipcRenderer.on('waypoint:flush', () => {
  Promise.resolve()
    .then(() => flush?.())
    .catch(() => {})
    .finally(() => ipcRenderer.send('waypoint:flushed'));
});
// The test harnesses save at once instead of waiting for edits to pause.
const saveDelay = Number(
  process.argv.find((arg) => arg.startsWith('--waypoint-save-delay='))?.split('=')[1] ?? NaN,
);
contextBridge.exposeInMainWorld('waypoint', {
  saveDelay: Number.isFinite(saveDelay) ? saveDelay : undefined,
  request: (path, method, body) => ipcRenderer.invoke('waypoint:request', { path, method, body }),
  cancel: () => ipcRenderer.invoke('waypoint:cancel'),
  // Where a file the DM picked is, to look beside it for a backup's pictures.
  pathOf: (file) => webUtils.getPathForFile(file),
  // Generation progress: one short label each time it changes. Returns the function that stops listening.
  onProgress: (listener) => {
    const handler = (_event, progress) => listener(String(progress?.label || ''));
    ipcRenderer.on('waypoint:progress', handler);
    return () => ipcRenderer.removeListener('waypoint:progress', handler);
  },
  // The page's save flush. Returns the function that removes it.
  onFlush: (listener) => {
    flush = listener;
    return () => {
      if (flush === listener) flush = null;
    };
  },
});
