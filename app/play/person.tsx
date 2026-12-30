import { BookOpen, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { useId } from 'react';
import SceneText from '../../components/scene-text';
import { curly } from '../../lib/curly';
import type { WikiPage } from '../../lib/memory';
import { personOn, type Made, type Part } from '../../lib/made-up';
import { SayBox } from './parts';

// Somebody made up at the table (lib/made-up): everything there is to them, and another try at any part of it. What
// changes here changes their wiki page, and who the scene says is there.

const rows: [Part, keyof Made, string, string][] = [
  ['look', 'look', 'Look', 'Another look'],
  ['voice', 'voice', 'Voice', 'Another voice'],
  ['wants', 'wants', 'Wants', 'Another want'],
  ['heard', 'heard', 'Has heard', 'Another rumour'],
];
function Another({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="person-again" onClick={onClick}>
      <Shuffle size={16} aria-hidden="true" />
      {label}
    </button>
  );
}
export function PersonPage({
  page,
  busy,
  onAgain,
  onClaude,
  onWho,
  onWiki,
  onDrop,
  onClose,
}: {
  page: WikiPage;
  busy: boolean;
  onAgain: (part: Part) => void;
  // Only while Claude is on.
  onClaude?: () => void;
  onWho: (who: string) => void;
  onWiki: () => void;
  onDrop: () => void;
  onClose: () => void;
}) {
  const made = personOn(page),
    id = useId(),
    named = (who: string) => who.trim() !== made.who && onWho(who);
  return (
    <article className="card-page person-page">
      <h2 tabIndex={-1}>{curly(page.title)}</h2>
      <Another label="Another name" onClick={() => onAgain('name')} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          named(String(new FormData(e.currentTarget).get('who')));
        }}
      >
        <label htmlFor={id}>Who are they?</label>
        <input
          // Claude may answer it too, and then the box says so.
          key={made.who}
          id={id}
          name="who"
          defaultValue={made.who}
          maxLength={160}
          autoComplete="off"
          placeholder="The barkeep"
          onBlur={(e) => named(e.target.value)}
        />
      </form>
      {made.first && <SayBox text={made.first} note="The first thing they say" />}
      <dl>
        {rows.map(
          ([part, key, label, another]) =>
            made[key] && (
              <div key={part}>
                <dt>{label}</dt>
                <dd>
                  <SceneText
                    text={[made[key], part === 'voice' && made.manner].filter(Boolean).join(' ')}
                  />
                </dd>
                <Another label={another} onClick={() => onAgain(part)} />
              </div>
            ),
        )}
      </dl>
      <div className="stage-do">
        <button type="button" className="stage-main" onClick={onClose}>
          Back to the scene
        </button>
        {onClaude && (
          <button
            type="button"
            className="stage-plain"
            disabled={busy}
            title="Fits them to this scene and to what has happened. Uses Claude."
            onClick={onClaude}
          >
            <Sparkles size={17} aria-hidden="true" />
            {busy ? 'Claude is writing…' : 'Have Claude write them'}
          </button>
        )}
        <button type="button" className="stage-plain" onClick={onWiki}>
          <BookOpen size={17} aria-hidden="true" />
          Open their page
        </button>
        <button type="button" className="stage-plain" onClick={onDrop}>
          <Trash2 size={17} aria-hidden="true" />
          Take them out
        </button>
      </div>
    </article>
  );
}
