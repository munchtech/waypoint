// Map and token pictures are data URLs inside a campaign, up to several megabytes each, so they are nearly all of a save.
// The desktop store keeps each one once (desktop/campaign-store.ts), and the window leaves out of a save the ones the
// store already has, so an edit sends what was written rather than every map.

// The most a save or a backup file may hold: room for a campaign's full set of maps (48 at up to 6 MB each) and the rest
// of its data. A string much larger than this nears what V8 can hold at all.
export const SAVE_LIMIT = 400_000_000;

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => !!v && typeof v === 'object' && !Array.isArray(v);
const pictured = ['maps', 'tokens'];

// The document with each map's and token's picture replaced by what `swap` gives back. Everything else is the same
// object, and keys keep their order. `at` names the picture's place; it is empty for a second one with the same ids,
// which can't be told from the first.
export function swapPictures<T>(document: T, swap: (image: unknown, at: string) => unknown): T {
  if (!isObject(document) || !Array.isArray(document.campaigns)) return document;
  const seen = new Set<string>();
  const place = (...ids: unknown[]) => {
    const at = ids.join('\n');
    if (seen.has(at)) return '';
    seen.add(at);
    return at;
  };
  const campaigns = document.campaigns.map((c: unknown) => {
    if (!isObject(c) || !isObject(c.memory)) return c;
    const memory: Saved = { ...c.memory };
    for (const list of pictured) {
      const items = memory[list];
      if (Array.isArray(items))
        memory[list] = items.map((item: unknown) =>
          isObject(item) && 'image' in item
            ? { ...item, image: swap(item.image, place(c.id, list, item.id)) }
            : item,
        );
    }
    return { ...c, memory };
  });
  return { ...document, campaigns };
}

// Where a picture is kept apart from its document, by its hash: in the desktop store, and in an automatic backup.
export const PICTURE = '$picture';
export const pictureOf = (image: unknown) => {
  const id = isObject(image) && image[PICTURE];
  return typeof id === 'string' ? id : '';
};
// The hashes of the pictures a document has apart from it.
export function picturesApart(document: unknown) {
  const ids = new Set<string>();
  swapPictures(document, (image) => {
    const id = pictureOf(image);
    if (id) ids.add(id);
    return image;
  });
  return [...ids];
}

// In a save, the picture this map or token had in the save before.
const KEPT = '$kept';
export const isKept = (image: unknown) => isObject(image) && image[KEPT] === true;

// What the window knows the store has. A test harness's store never says it keeps pictures, so it gets whole saves.
export class HeldPictures {
  private held = new Map<string, unknown>();
  // After a load or a save the store answered for.
  hold(document: unknown) {
    this.held.clear();
    swapPictures(document, (image, at) => {
      if (at) this.held.set(at, image);
      return image;
    });
  }
  // A copy of the document that leaves out the pictures the store has.
  leaveOut<T>(document: T): T {
    if (!this.held.size) return document;
    return swapPictures(document, (image, at) =>
      at && typeof image === 'string' && this.held.get(at) === image ? { [KEPT]: true } : image,
    );
  }
}
