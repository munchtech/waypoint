import { useEffect, useReducer } from 'react';
import { shrinkPicture } from '../lib/shrink-picture';

// A campaign's maps are large, and a list of scenes shows each the size of a stamp. This makes a copy of a picture the
// size it is shown at, once, and keeps it while the app is open.
const ready = new Map<string, string>();
let last: Promise<unknown> = Promise.resolve();
// A campaign's maps run to 50 megapixels, and opening one on the page would hold up the screen: it is done apart from it,
// or on the page after all where that can't start.
async function shrink(...picture: Parameters<typeof shrinkPicture>) {
  const small = await new Promise<string>((done) => {
    const apart = new Worker(new URL('./small-picture-worker.ts', import.meta.url), {
        type: 'module',
      }),
      end = (answer: string) => {
        apart.terminate();
        done(answer);
      };
    apart.onmessage = (e: MessageEvent<string>) => end(e.data);
    apart.onerror = () => end('');
    apart.postMessage(picture);
  }).catch(() => '');
  return small || shrinkPicture(...picture);
}
// '' until it is ready, or when there is no picture. `first` doesn't wait behind the others.
export function useSmallPicture(
  picture: { id: string; image: string } | undefined,
  width: number,
  height: number,
  first = false,
) {
  const [, made] = useReducer((n: number) => n + 1, 0),
    image = picture?.image || '',
    key = picture && image ? [picture.id, image.length, width, height].join('|') : '';
  useEffect(() => {
    if (!key || ready.has(key)) return;
    let on = true;
    // One at a time, so opening a night doesn't open every map at once.
    const mine = (first ? Promise.resolve() : last)
      .then(async () => {
        if (!ready.has(key)) ready.set(key, await shrink(image, width, height));
      })
      .catch(() => ready.set(key, ''))
      .then(() => {
        if (on) made();
      });
    if (!first) last = mine;
    return () => {
      on = false;
    };
  }, [key, image, width, height, first]);
  return ready.get(key) || '';
}
