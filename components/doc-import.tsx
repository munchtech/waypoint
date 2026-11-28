import { useState } from 'react';
import { ArrowLeft, FileUp, ListChecks, X } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { uid } from '../lib/campaign';
import { DOC_LIMIT, docPages, docSections, type DocSection } from '../lib/doc-import';
import { memoryOf, pageKinds } from '../lib/memory';
import { plainPreview } from '../lib/plain-text';

type Row = DocSection & { use: boolean; known: boolean };
// Turns a campaign document into wiki pages without Claude: the DM picks a file or pastes text, checks the pages found
// under each heading, and adds the ones they want. Nothing is sent anywhere.
export default function DocImport({
  campaign,
  update,
  onDone,
  onCancel,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
  onDone: (added: number) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(''),
    [source, setSource] = useState(''),
    [error, setError] = useState(''),
    [rows, setRows] = useState<Row[] | null>(null),
    [more, setMore] = useState(0);
  function read(content: string, from: string) {
    const found = docSections(campaign, content);
    if (!found.sections.length) {
      setError(
        'No headings found. Put # before each heading (Markdown), or give each name its own line with a blank line before it.',
      );
      return;
    }
    setError('');
    setSource(from);
    setMore(found.more);
    setRows(found.sections.map((s) => ({ ...s, use: !s.existing, known: false })));
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_000_000) {
      setError('Choose a document smaller than 2 MB, or split it in two.');
      return;
    }
    const content = await file.text();
    if (content.length > DOC_LIMIT) {
      setError('This document is over 400,000 characters. Split it in two; nothing was imported.');
      return;
    }
    setText(content);
    read(content, file.name);
  }
  const set = (i: number, change: Partial<Row>) =>
    setRows((r) => r && r.map((x, j) => (j === i ? { ...x, ...change } : x)));
  const chosen = rows?.filter((r) => r.use && !r.existing) || [];
  function save() {
    const pages = docPages(campaign, chosen, new Date().toISOString(), uid);
    if (pages.length)
      update((c) => {
        const m = memoryOf(c);
        return { ...c, memory: { ...m, pages: [...m.pages, ...pages] } };
      });
    onDone(pages.length);
  }
  if (!rows)
    return (
      <div className="doc-import">
        <p className="tiny muted">
          Each heading becomes a wiki page, and the text under it becomes the page. A heading like
          People, Places or Factions sets the kind of the pages under it. This doesn’t use Claude,
          and nothing leaves this computer.
        </p>
        <div className="doc-import-source">
          <label className="button">
            <FileUp size={14} />
            Choose a document (.md, .txt)
            <input
              type="file"
              accept=".md,.markdown,.txt,text/plain,text/markdown"
              hidden
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <span className="tiny muted">or paste it below</span>
        </div>
        <label>
          Your document
          <textarea
            rows={8}
            value={text}
            maxLength={DOC_LIMIT}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              '## People\n### Mira\nThe lamplighter who hires the party.\n\n## Places\n### Saltmarsh\nA marsh town that hears a drowned bell.'
            }
          />
        </label>
        <p className="tiny muted">
          From Word or Google Docs, download the document as Markdown (.md) or plain text, or copy
          and paste it here.
        </p>
        {error && (
          <p className="error-text tiny" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {onCancel && (
            <button className="button" onClick={onCancel}>
              <X size={14} />
              Cancel
            </button>
          )}
          <button
            className="button primary"
            disabled={!text.trim()}
            onClick={() => read(text, 'the pasted text')}
          >
            <ListChecks size={14} />
            Find the pages
          </button>
        </div>
      </div>
    );
  return (
    <div className="doc-import">
      <p className="tiny muted" role="status">
        Found {rows.length} {rows.length === 1 ? 'page' : 'pages'} in {source}
        {more ? ` (the first ${rows.length}; ${more} more were left out)` : ''}. Untick any you
        don’t want, and check each kind. Pages stay Planned and DM only unless the players know
        them.
      </p>
      <ul className="doc-import-list">
        {rows.map((r, i) => (
          <li key={r.title} className={r.existing ? 'existing' : ''}>
            <input
              type="checkbox"
              aria-label={'Add ' + r.title}
              checked={r.use && !r.existing}
              disabled={r.existing}
              onChange={(e) => set(i, { use: e.target.checked })}
            />
            <div className="doc-import-page">
              <strong>{r.title}</strong>
              <span className="tiny muted">
                {r.existing
                  ? 'Already in the wiki, so it is skipped.'
                  : (r.group ? r.group + ' · ' : '') +
                    (plainPreview(r.body, 120) || 'No text yet.')}
              </span>
            </div>
            <select
              aria-label={r.title + ' kind'}
              value={r.kind}
              disabled={r.existing || !r.use}
              onChange={(e) => set(i, { kind: e.target.value as Row['kind'] })}
            >
              {pageKinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <label className="check-label">
              <input
                type="checkbox"
                checked={r.known}
                disabled={r.existing || !r.use}
                onChange={(e) => set(i, { known: e.target.checked })}
              />
              <span>Players know</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="modal-actions">
        <button className="button" onClick={() => setRows(null)}>
          <ArrowLeft size={14} />
          Back
        </button>
        <button className="button primary" disabled={!chosen.length} onClick={save}>
          <ListChecks size={14} />
          {chosen.length
            ? `Add ${chosen.length} ${chosen.length === 1 ? 'page' : 'pages'} to the wiki`
            : 'Add to the wiki'}
        </button>
      </div>
    </div>
  );
}
