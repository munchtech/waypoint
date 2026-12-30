import { createContext, Fragment, useContext, type ReactNode } from 'react';
import { Swords } from 'lucide-react';
import { useCampaignLinks, useMentionRenderer } from './campaign-links';
import { withTallies } from './skill-tally';
import SoundLink from './sound-link';
import { curler } from '../lib/curly';
import { goPlaces, isGoPlace } from '../lib/go-links';
import { safeWebLink } from '../lib/safe-web-link';

// Opens a prepared card by its id, where the text links to one.
export const OpenCard = createContext<((id: string) => void) | null>(null);

const mark = /\[([^\]]*)\]\(([^)\s]+)\)|\*\*([\s\S]+?)\*\*|\*([^*\n]+)\*/;
// One line or paragraph of a scene: emphasis, names that open their page, and links to cards, fights and sounds. The
// whole of the notes is shown with components/book-text instead.
export default function SceneText({ text }: { text: string }) {
  const mention = useMentionRenderer(undefined, true),
    links = useCampaignLinks(),
    openCard = useContext(OpenCard),
    seen = new Set<string>(),
    curly = curler();
  function pieces(part: string, linked = false): ReactNode[] {
    const out: ReactNode[] = [];
    for (let rest = part, n = 0; rest; n++) {
      const m = mark.exec(rest),
        words = m ? rest.slice(0, m.index) : rest;
      if (words)
        out.push(
          <Fragment key={'t' + n}>
            {linked
              ? curly(words)
              : withTallies(words, (t) => mention(t, seen, curly), text + '@' + n)}
          </Fragment>,
        );
      if (!m) break;
      const [all, label, href, bold, italic] = m;
      out.push(
        bold !== undefined ? (
          <strong key={n}>{pieces(bold, linked)}</strong>
        ) : italic !== undefined ? (
          <em key={n}>{pieces(italic, linked)}</em>
        ) : (
          <Fragment key={n}>{link(href, pieces(label, true))}</Fragment>
        ),
      );
      rest = rest.slice(m.index + all.length);
    }
    return out;
  }
  function link(href: string, label: ReactNode): ReactNode {
    const at = href.indexOf(':'),
      what = href.slice(at + 1);
    switch (href.slice(0, at)) {
      case 'play':
        return openCard ? (
          <button type="button" className="play-link" onClick={() => openCard(what)}>
            {label}
          </button>
        ) : (
          label
        );
      case 'fight':
        return links?.onFight ? (
          <button type="button" className="fight-link" onClick={() => links.onFight!(what)}>
            <Swords size={13} aria-hidden="true" /> {label}
          </button>
        ) : (
          label
        );
      case 'sound':
        return links?.campaign ? (
          <SoundLink campaign={links.campaign} name={what}>
            {label}
          </SoundLink>
        ) : (
          label
        );
      case 'go':
        return links?.onGo && isGoPlace(what) ? (
          <button
            type="button"
            className="go-link"
            title={'Open ' + goPlaces[what]}
            onClick={() => links.onGo!(what)}
          >
            {label}
          </button>
        ) : (
          label
        );
      default: {
        const web = safeWebLink(href);
        return web ? (
          <a href={web} target="_blank" rel="noopener noreferrer" title={web}>
            {label}
          </a>
        ) : (
          label
        );
      }
    }
  }
  return <>{pieces(text)}</>;
}
