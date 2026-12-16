import { useState, type ReactNode } from 'react';
import { Play, Square } from 'lucide-react';
import type { Campaign } from '../lib/campaign';
import { playNamedSound } from '../lib/foundry-live';
import { useFoundryWorld } from './foundry-live';

// A `sound:<name>` link in the notes: a button that plays that sound in Foundry for everyone, where the scene calls for
// it. With no Foundry world open it reads as plain text.
export default function SoundLink({
  campaign,
  name,
  children,
}: {
  campaign: Campaign;
  name: string;
  children: ReactNode;
}) {
  const { pairing, online } = useFoundryWorld(campaign);
  const [state, setState] = useState<'' | 'busy' | 'playing'>(''),
    [failed, setFailed] = useState('');
  if (!pairing || !online) return <>{children}</>;
  const playing = state === 'playing';
  return (
    <>
      <button
        type="button"
        className={'sound-link' + (playing ? ' playing' : '')}
        disabled={state === 'busy'}
        title={(playing ? 'Stop it' : 'Play it') + ' in Foundry, for everyone'}
        onClick={() => {
          setState('busy');
          setFailed('');
          playNamedSound(pairing.id, name, playing).then(
            () => setState(playing ? '' : 'playing'),
            (e: unknown) => {
              setState('');
              setFailed(e instanceof Error ? e.message : 'Foundry did not answer.');
            },
          );
        }}
      >
        {playing ? <Square size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}{' '}
        {playing ? 'Stop ' : ''}
        {children}
      </button>
      {failed && (
        <small className="muted" role="status">
          {' '}
          {failed}
        </small>
      )}
    </>
  );
}
