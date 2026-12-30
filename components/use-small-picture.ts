import { useEffect, useReducer } from 'react';

// A campaign's maps are large, and a list of scenes shows each the size of a stamp. This makes a copy of a picture the
// size it is shown at, once, and keeps it while the app is open.
const ready = new Map<string, string>();
let last: Promise<unknown> = Promise.resolve();
async function shrink(image: string, width: number, height: number) {
  const img = new Image();
  img.src = image;
  await img.decode();
  // The middle of the picture, filling the shape.
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight),
    w = width / scale,
    h = height / scale,
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (!pen) return image;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(
    img,
    (img.naturalWidth - w) / 2,
    (img.naturalHeight - h) / 2,
    w,
    h,
    0,
    0,
    width,
    height,
  );
  return canvas.toDataURL('image/webp', 0.85);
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
