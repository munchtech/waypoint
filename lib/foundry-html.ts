// Foundry journal HTML back to the Markdown Waypoint keeps, for edits made in Foundry and entries brought into the wiki.
// It reads the tags Foundry's editor writes (paragraphs, headings, lists, emphasis, links, quotes, tables as text) and
// drops everything else; content links (@UUID[...]{Name}) keep their name, which Waypoint links again by itself.
const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};
export function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === '#') {
      const n =
        code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return entities[code.toLowerCase()] ?? all;
  });
}

export function htmlToMarkdown(html: string) {
  const source = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template|iframe|object)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, '$1')
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, '$1')
    .replace(/@UUID\[[^\]]*\]/g, '')
    // dnd5e's roll buttons and rule links (lib/foundry-enrich) keep the words they show.
    .replace(/\[\[\/[a-z]+ [^\]]*\]\]\{([^}]*)\}/gi, '$1')
    .replace(/&(?:amp;)?Reference\[[^\]]*\]\{([^}]*)\}/g, '$1')
    .replace(/&(?:amp;)?Reference\[([^\]]*)\]/g, '$1');
  let out = '';
  const lists: { ordered: boolean; n: number }[] = [];
  const links: string[] = [];
  let quote = 0;
  const block = () => {
    out = out.replace(/[ \t]+$/, '');
    if (out && !out.endsWith('\n\n')) out += out.endsWith('\n') ? '\n' : '\n\n';
  };
  const line = () => {
    out = out.replace(/[ \t]+$/, '');
    if (out && !out.endsWith('\n')) out += '\n';
  };
  const lead = () => (quote ? '> '.repeat(quote) : '');
  for (const part of source.split(/(<[^>]*>)/)) {
    if (!part) continue;
    const tag = /^<(\/?)([a-z][a-z0-9]*)\b([^>]*)>$/i.exec(part);
    if (!tag) {
      if (part.startsWith('<')) continue;
      const words = decodeEntities(part).replace(/\s+/g, ' ');
      if (!words.trim() && (!out || out.endsWith('\n'))) continue;
      if (!out || out.endsWith('\n')) out += lead() + words.replace(/^ /, '');
      else out += words;
      continue;
    }
    const close = tag[1] === '/',
      name = tag[2].toLowerCase(),
      attrs = tag[3];
    if (name === 'br') {
      out += '  \n' + lead();
    } else if (/^h[1-6]$/.test(name)) {
      if (close) block();
      else {
        block();
        out += lead() + '#'.repeat(Number(name[1])) + ' ';
      }
    } else if (['p', 'div', 'section', 'article', 'figure', 'table', 'tr'].includes(name)) {
      if (name === 'tr') line();
      else block();
    } else if (name === 'td' || name === 'th') {
      if (!close && !out.endsWith('\n')) out += ' · ';
    } else if (name === 'blockquote') {
      block();
      quote = Math.max(0, quote + (close ? -1 : 1));
    } else if (name === 'ul' || name === 'ol') {
      if (close) {
        lists.pop();
        if (!lists.length) block();
      } else {
        if (!lists.length) block();
        else line();
        lists.push({ ordered: name === 'ol', n: 0 });
      }
    } else if (name === 'li') {
      if (!close) {
        line();
        const l = lists[lists.length - 1] || { ordered: false, n: 0 };
        l.n++;
        out +=
          lead() + '  '.repeat(Math.max(0, lists.length - 1)) + (l.ordered ? l.n + '. ' : '- ');
      }
    } else if (name === 'strong' || name === 'b') {
      out += '**';
    } else if (name === 'em' || name === 'i') {
      out += '*';
    } else if (name === 'hr') {
      block();
      out += '---';
      block();
    } else if (name === 'a') {
      if (close) {
        const href = links.pop();
        if (href) out += '](' + href + ')';
      } else {
        const href = /\bhref\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
        const url = decodeEntities((href && (href[2] ?? href[3])) || '');
        if (/^(https?:|mailto:)/i.test(url)) {
          out += '[';
          links.push(url.replace(/[()\s]/g, encodeURIComponent));
        } else links.push('');
      }
    }
  }
  return out
    .replace(/\*\*\s*\*\*/g, '')
    .replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n'))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
