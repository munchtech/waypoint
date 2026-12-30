// Typed quotation marks as printed ones, for the words a DM reads aloud: "Rest your oar" becomes “Rest your oar”. It is
// given a text piece by piece, in order, and remembers how the last one ended, so a mark beside a name or an italic word
// still turns the right way.
export function curler() {
  let before = '';
  return (text: string) => {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      let mark = text[i];
      if (mark === '"' || mark === "'") {
        const next = text[i + 1],
          opens =
            (!before || /[\s([{“‘/]/.test(before) || (/[—–-]/.test(before) && !!next)) &&
            !(next && /[\s.,;:!?)\]—–]/.test(next));
        mark =
          mark === '"'
            ? opens
              ? '“'
              : '”'
            : // 'tis and 'em have lost a letter there: that mark is an apostrophe.
              opens && !/^(?:tis|twas|em|cause|til|round|\d0s)(?!\p{L})/iu.test(text.slice(i + 1))
              ? '‘'
              : '’';
      }
      out += mark;
      before = mark;
    }
    return out;
  };
}
// One title or label by itself.
export const curly = (text: string) => curler()(text);
