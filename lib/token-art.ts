import { z } from 'zod';

// Token pictures for Foundry, each named for the creature it shows. The DM adds a folder of them at once
// (components/token-art.tsx); a sync gives each stat block's actor its picture, and a fight or a dragged creature puts
// it on that creature's tokens.
export const TOKEN_LIMIT = 300,
  TOKEN_IMAGE_MAX = 400_000,
  TOKEN_SIDE = 400;
export const tokenArt = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  image: z
    .string()
    .max(TOKEN_IMAGE_MAX)
    .regex(/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
  updated: z.string(),
});
export type TokenArt = z.infer<typeof tokenArt>;

export const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// A picture's name from its file: "Tobias Quill.png" is Tobias Quill.
export const tokenName = (file: string) =>
  file
    .replace(/\.[^.]+$/, '')
    .replace(/_+/g, ' ')
    .trim()
    .slice(0, 120);

// The picture for a creature, from its names in order (its name in the encounter, then its stat block's): one named
// exactly for it, else the longest whose name is a whole-word part of it, so Hushman serves Gate Hushman and Tobias
// Quill serves Hushman Tobias Quill.
export function artFor(arts: readonly TokenArt[], ...names: (string | undefined)[]) {
  const wanted = names.filter((n): n is string => !!n).map((n) => ' ' + words(n) + ' ');
  const named = arts.map((a) => ({ a, w: words(a.name) })).filter((x) => x.w);
  for (const w of wanted) {
    const exact = named.find((x) => ' ' + x.w + ' ' === w);
    if (exact) return exact.a;
  }
  for (const w of wanted) {
    const part = named
      .filter((x) => w.includes(' ' + x.w + ' '))
      .sort((x, y) => y.w.length - x.w.length)[0];
    if (part) return part.a;
  }
  return undefined;
}

// Pictures added with these names: a name already here gets the new picture.
export function withArt(list: readonly TokenArt[], add: readonly TokenArt[]) {
  const same = (a: TokenArt, b: TokenArt) => words(a.name) === words(b.name);
  return [
    ...list.map((a) => {
      const next = add.find((b) => same(a, b));
      return next ? { ...next, id: a.id } : a;
    }),
    ...add.filter((b) => !list.some((a) => same(a, b))),
  ].slice(0, TOKEN_LIMIT);
}
