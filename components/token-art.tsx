'use client';
import { useRef, useState } from 'react';
import { uid, type Campaign } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import {
  TOKEN_IMAGE_MAX,
  TOKEN_LIMIT,
  TOKEN_SIDE,
  tokenName,
  withArt,
  words,
  type TokenArt,
} from '../lib/token-art';

// A token picture kept small and square, with its see-through background: WebP where the system can make it, else PNG.
async function readTokenImage(file: File) {
  if (!/^image\/(png|webp|jpeg)$/.test(file.type))
    throw new Error('isn’t a PNG, WebP or JPEG picture');
  if (file.size > 30_000_000) throw new Error('is over 30 MB');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('could not be read');
  }
  const side = Math.min(TOKEN_SIDE, Math.max(bitmap.width, bitmap.height));
  const scale = side / Math.max(bitmap.width, bitmap.height);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  canvas.getContext('2d')!.drawImage(bitmap, (side - w) / 2, (side - h) / 2, w, h);
  bitmap.close();
  for (const quality of [0.9, 0.8, 0.65, 0.5]) {
    const image = canvas.toDataURL('image/webp', quality);
    if (image.startsWith('data:image/webp') && image.length <= TOKEN_IMAGE_MAX) return image;
  }
  const png = canvas.toDataURL('image/png');
  if (png.length <= TOKEN_IMAGE_MAX) return png;
  throw new Error('has too much detail to keep');
}

// The pictures in these files, each named for its file, or all for the one creature; and why any were left out.
export async function readTokenFiles(files: readonly File[], name = '') {
  const updated = new Date().toISOString(),
    add: TokenArt[] = [],
    bad: string[] = [];
  for (const file of files) {
    const own = name || tokenName(file.name);
    try {
      if (!words(own)) throw new Error('has no name');
      add.push({ id: uid(), name: own.slice(0, 120), image: await readTokenImage(file), updated });
    } catch (e) {
      bad.push(file.name + ' ' + (e instanceof Error ? e.message : String(e)));
    }
  }
  return { add, bad };
}

// Token pictures, each named for its creature: a whole folder of them goes in at once, and a picture with a name already
// here replaces it. A sync gives each stat block's actor its picture; fights and dragged creatures put it on their tokens.
export function TokenArtPanel({
  campaign,
  update,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const arts = memoryOf(campaign).tokens || [];
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const save = (fn: (list: TokenArt[]) => TokenArt[]) =>
    update((c) => {
      const m = memoryOf(c);
      return { ...c, memory: { ...m, tokens: fn(m.tokens || []) } };
    });

  async function addArt(files: File[]) {
    setBusy(true);
    const { add, bad } = await readTokenFiles(files);
    const replaced = add.filter((a) => arts.some((b) => words(b.name) === words(a.name))).length;
    const room = TOKEN_LIMIT - arts.length;
    if (add.length - replaced > room)
      bad.push(`only ${TOKEN_LIMIT} pictures fit, so some were left out`);
    if (add.length) save((list) => withArt(list, add));
    const added = add.length - replaced;
    setMessage(
      [
        add.length
          ? `${added} token picture${added === 1 ? '' : 's'} added${replaced ? `, ${replaced} replaced` : ''}. Sync to Foundry to put them on the creatures.`
          : '',
        bad.length ? 'Not added: ' + bad.join('; ') + '.' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    setBusy(false);
  }

  return (
    <section className="campaign-book-panel token-art" aria-label="Token pictures">
      <h3>Token pictures</h3>
      <p className="muted">
        Name each picture for its creature, such as Tobias Quill.png. One for a kind covers them
        all: Hushman.png is also the Gate Hushman’s. Square PNGs with a see-through background look
        best.
      </p>
      <div className="book-actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? 'Adding…' : 'Import token pictures'}
        </button>
        <span className="muted tiny">
          {arts.length} of {TOKEN_LIMIT}
        </span>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept="image/png,image/webp,image/jpeg"
          aria-label="Token pictures to import"
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            e.target.value = '';
            if (files.length) void addArt(files);
          }}
        />
      </div>
      {message && (
        <p className="book-message" role="status">
          {message}
        </p>
      )}
      {arts.length > 0 && (
        <ul className="token-art-list">
          {[...arts]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((a) => (
              <li key={a.id}>
                <img src={a.image} alt="" width={40} height={40} />
                <span>{a.name}</span>
                <button
                  type="button"
                  className="text-button"
                  aria-label={'Remove ' + a.name}
                  onClick={() => save((list) => list.filter((x) => x.id !== a.id))}
                >
                  Remove
                </button>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
