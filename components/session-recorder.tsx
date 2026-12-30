'use client';
type RecorderReply = {
  error?: string;
  id?: string;
  recordings?: Recording[];
  jobs?: Record<string, { state: string; segments: number; error?: string }>;
  speechReady?: boolean;
  speechFolder?: string;
  invalidRecordings?: number;
};
import { importTranscript, timestamp } from '../lib/transcript-import';
import TranscriptReview from './transcript-review';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Mic, Square, Pause, Play, Flag, Upload, FileText } from 'lucide-react';
import { appFetch } from '../lib/transport';
import { memoryOf } from '../lib/memory';
import { count } from '../lib/plural';
import type { Campaign } from '../lib/campaign';
type Recording = {
  id: string;
  sessionId: string;
  title: string;
  created: string;
  bytes: number;
  state: string;
  markers: { seconds: number; label: string }[];
};
const stamp = timestamp;
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\.$/, '');
// The microphone and capture chosen last time, kept on this computer. Everyone's agreement is asked for again each time
// Waypoint opens.
const setupKey = 'waypoint-recorder';
type Setup = { device: string; system: boolean };
function lastSetup(): Setup {
  try {
    const v = JSON.parse(localStorage.getItem(setupKey) || 'null') as Setup | null;
    if (v && typeof v.device === 'string' && typeof v.system === 'boolean') return v;
  } catch {}
  return { device: '', system: true };
}
async function api(action: string, body: unknown) {
  const r = await appFetch('/api/recordings/' + action, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const result = (await r.json()) as RecorderReply;
  if (!r.ok) throw new Error(result.error || 'Recording operation failed');
  return result;
}
export default function SessionRecorder({
  campaign,
  sessionId,
  visible,
  slot,
  update,
  onActive,
}: {
  campaign: Campaign;
  sessionId: string;
  visible: boolean;
  // The place the Play screen keeps for a running recording: a small tile there, with its controls under it when pressed.
  // Without one it floats at the foot of every page but its own.
  slot?: HTMLElement | null;
  update: (fn: (c: Campaign) => Campaign) => void;
  onActive: (active: boolean) => void;
}) {
  const [review, setReview] = useState('');
  const [recordings, setRecordings] = useState<Recording[]>([]),
    [active, setActive] = useState(''),
    [paused, setPaused] = useState(false),
    [elapsed, setElapsed] = useState(0),
    [consent, setConsent] = useState(false),
    [setup, setSetup] = useState(lastSetup),
    [error, setError] = useState(''),
    // Why the last recording stopped by itself. It shows on every page until it is dismissed or recording starts again;
    // other trouble stays in the panel.
    [failed, setFailed] = useState(''),
    [pending, setPending] = useState(false),
    [speechReady, setSpeechReady] = useState(false),
    [speechFolder, setSpeechFolder] = useState(''),
    [jobs, setJobs] = useState<Record<string, { state: string; segments: number; error?: string }>>(
      {},
    ),
    [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [level, setLevel] = useState(0),
    [notice, setNotice] = useState('');
  const system = setup.system,
    // A microphone that is not plugged in tonight gives way to the default one.
    device = devices.some((d) => d.deviceId === setup.device) ? setup.device : '';
  function choose(change: Partial<Setup>) {
    const next = { ...setup, ...change };
    setSetup(next);
    try {
      localStorage.setItem(setupKey, JSON.stringify(next));
    } catch {}
  }
  const currentCampaign = useRef(campaign.id);
  useEffect(() => {
    currentCampaign.current = campaign.id;
  }, [campaign.id]);
  const recorder = useRef<MediaRecorder | null>(null),
    streams = useRef<MediaStream[]>([]),
    audio = useRef<AudioContext | null>(null),
    analyser = useRef<AnalyserNode | null>(null),
    writes = useRef(Promise.resolve()),
    sequence = useRef(0),
    failure = useRef(false),
    started = useRef(0),
    pauseStart = useRef(0),
    pauseTotal = useRef(0),
    marked = useRef(new Set<string>());
  async function refresh() {
    try {
      const data = await api('list', { campaignId: campaign.id });
      if (currentCampaign.current !== campaign.id) return;
      setRecordings(data.recordings ?? []);
      setJobs(data.jobs ?? {});
      setSpeechReady(data.speechReady ?? false);
      setSpeechFolder(data.speechFolder ?? '');
      if (data.invalidRecordings)
        setError(
          `${data.invalidRecordings} recording metadata file(s) could not be read. Their audio is preserved in the app data folder.`,
        );
    } catch (e) {
      setError(reason(e) + '.');
    }
  }
  const [reviewCampaign, setReviewCampaign] = useState(campaign.id);
  if (reviewCampaign !== campaign.id) {
    setReviewCampaign(campaign.id);
    setReview('');
  }
  // Polls recording status for the selected campaign while the list is on screen; the effect event always runs the latest
  // refresh without restarting the timer.
  const pollRecordings = useEffectEvent(() => {
    void refresh();
  });
  useEffect(() => {
    if (!visible) return;
    const first = setTimeout(() => pollRecordings(), 0),
      t = setInterval(() => pollRecordings(), 3000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [campaign.id, visible]);
  // A microphone plugged in after Waypoint opened joins the list.
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media) return;
    const list = () =>
      void media
        .enumerateDevices()
        .then((ds) => setDevices(ds.filter((d) => d.kind === 'audioinput')))
        .catch(() => {});
    list();
    media.addEventListener('devicechange', list);
    return () => media.removeEventListener('devicechange', list);
  }, []);
  // A moment marked at the table, here or in Foundry, is bookmarked in the recording too.
  const bookmarkMarks = useEffectEvent(() => {
    for (const mark of memoryOf(campaign).markers || []) {
      if (marked.current.has(mark.id)) continue;
      marked.current.add(mark.id);
      void api('marker', {
        id: active,
        seconds: elapsed,
        label: mark.kind + (mark.text ? ': ' + mark.text : ''),
      }).catch(() => {});
    }
  });
  useEffect(() => {
    if (active) bookmarkMarks();
  }, [active, campaign]);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      if (!paused) setElapsed((Date.now() - started.current - pauseTotal.current) / 1000);
      if (analyser.current) {
        const data = new Uint8Array(analyser.current.fftSize);
        analyser.current.getByteTimeDomainData(data);
        setLevel(
          Math.min(
            100,
            Math.sqrt(data.reduce((sum, n) => sum + (n - 128) ** 2, 0) / data.length) * 4,
          ),
        );
      }
    }, 150);
    return () => clearInterval(t);
  }, [active, paused]);
  function release() {
    streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streams.current = [];
    audio.current?.close();
    audio.current = null;
    analyser.current = null;
  }
  async function start() {
    setPending(true);
    setError('');
    let id = '';
    try {
      if (!consent) throw new Error('Confirm everyone agrees to recording.');
      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: device ? { exact: device } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: false,
      });
      streams.current.push(microphone);
      if (system) {
        const desktop = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        streams.current.push(desktop);
        if (!desktop.getAudioTracks().length)
          throw new Error(
            'System audio is unavailable. Choose microphone only, or check your playback device.',
          );
      }
      const ctx = new AudioContext();
      audio.current = ctx;
      const destination = ctx.createMediaStreamDestination();
      const meter = ctx.createAnalyser();
      analyser.current = meter;
      streams.current.forEach((s) => {
        const audioOnly = new MediaStream(s.getAudioTracks());
        const source = ctx.createMediaStreamSource(audioOnly);
        source.connect(destination);
        source.connect(meter);
      });
      const meta = await api('start', {
        campaignId: campaign.id,
        sessionId,
        title: campaign.sessions.find((s) => s.id === sessionId)?.title,
        consent,
      });
      id = meta.id ?? '';
      const mr = new MediaRecorder(destination.stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 96000,
      });
      recorder.current = mr;
      sequence.current = 0;
      failure.current = false;
      writes.current = Promise.resolve();
      mr.ondataavailable = (e) => {
        if (!e.data.size) return;
        const index = sequence.current++;
        writes.current = writes.current
          .then(async () => {
            if (failure.current) return;
            const buffer = new Uint8Array(await e.data.arrayBuffer());
            let binary = '';
            for (let i = 0; i < buffer.length; i += 8192)
              binary += String.fromCharCode(...buffer.subarray(i, i + 8192));
            await api('chunk', { id: meta.id, sequence: index, data: btoa(binary) });
          })
          .catch((err) => {
            failure.current = true;
            setFailed(
              'The audio could not be saved: ' + reason(err) + '. What was saved before is kept.',
            );
            if (mr.state !== 'inactive') mr.stop();
          });
      };
      mr.onstop = async () => {
        release();
        await writes.current;
        try {
          await api('stop', { id: meta.id, failed: failure.current });
        } catch (e) {
          setFailed('The recording did not close: ' + reason(e) + '. Its saved audio is kept.');
        }
        setActive('');
        onActive(false);
        setPaused(false);
        refresh();
      };
      mr.onerror = () => {
        failure.current = true;
        setFailed('Recording failed. Saved audio is preserved.');
        if (mr.state !== 'inactive') mr.stop();
      };
      streams.current.forEach((s) =>
        s.getTracks().forEach(
          (t) =>
            (t.onended = () => {
              if (mr.state !== 'inactive') {
                failure.current = true;
                setFailed('An audio device disconnected. Saved audio is preserved.');
                mr.stop();
              }
            }),
        ),
      );
      started.current = Date.now();
      pauseTotal.current = 0;
      marked.current = new Set((memoryOf(campaign).markers || []).map((mark) => mark.id));
      setElapsed(0);
      mr.start(5000);
      setActive(meta.id ?? '');
      onActive(true);
      setPaused(false);
      setFailed('');
    } catch (e) {
      release();
      if (id) await api('stop', { id, failed: true }).catch(() => {});
      setError(e instanceof Error ? e.message : 'Unable to start recording');
    } finally {
      setPending(false);
    }
  }
  async function action(fn: () => Promise<void>) {
    setError('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(reason(e) + '.');
    }
  }
  async function addTranscript(r: Recording) {
    const data = await api('transcript', { id: r.id });
    importTranscript(r, data, []);
    update((c) => {
      const m = memoryOf(c),
        notes = importTranscript(r, data, m.notes);
      return { ...c, memory: { ...m, notes: [...notes, ...m.notes] } };
    });
    setNotice(
      'Saved transcript revision imported. Already-imported parts were skipped; earlier evidence is unchanged.',
    );
  }

  const tile = !!slot && !visible;
  // A press anywhere else closes the tile's controls, unless they say why the recording stopped.
  useEffect(() => {
    if (!tile || failed) return;
    const away = (e: PointerEvent) => {
      if (!slot.contains(e.target as Node)) slot.querySelector('details')?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [slot, tile, failed]);

  const panel = (
    <details
      open={failed || (active && !tile) ? true : undefined}
      className={
        tile ? 'recorder-tile' : 'paper recorder-panel ' + (!visible ? 'recorder-floating' : '')
      }
      style={!visible && !active && !failed ? { display: 'none' } : undefined}
    >
      <summary className="section-title">
        <h3>
          <Mic size={18} />{' '}
          {active ? 'Recording session' : failed ? 'Recording stopped' : 'Session recorder'}
        </h3>
        {!active && visible && (
          <span className="recorder-hint">
            Record the table, or import audio
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        )}
        {active && (
          <strong className="recording-indicator">
            {paused ? 'PAUSED' : '● REC'} {stamp(elapsed)}
          </strong>
        )}
      </summary>
      {failed && !active && (
        <div role="alert" className="recorder-stopped">
          <p className="error-text">{failed}</p>
          <div className="recorder-actions">
            {consent && (
              <button className="button primary" disabled={pending} onClick={start}>
                <Mic size={15} />
                {pending ? 'Starting…' : 'Record again'}
              </button>
            )}
            <button className="text-button" onClick={() => setFailed('')}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {active ? (
        <>
          <div className="audio-meter">
            <i style={{ width: level + '%' }} />
          </div>
          <div className="recorder-actions">
            <button
              className="button"
              onClick={() => {
                const mr = recorder.current;
                if (!mr) return;
                if (paused) {
                  pauseTotal.current += Date.now() - pauseStart.current;
                  mr.resume();
                } else {
                  pauseStart.current = Date.now();
                  mr.pause();
                }
                setPaused(!paused);
              }}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              className="button"
              onClick={() =>
                action(async () => {
                  await api('marker', { id: active, seconds: elapsed, label: 'Important moment' });
                })
              }
            >
              <Flag size={15} /> Bookmark moment
            </button>
            <button
              className="button primary"
              onClick={() => {
                if (recorder.current?.state !== 'inactive') recorder.current?.stop();
              }}
            >
              <Square size={15} /> Stop & save
            </button>
          </div>
          <p className="tiny muted">
            Audio is saved every five seconds, and each moment you mark at the table is bookmarked
            here. Keep Waypoint open until saving finishes.
          </p>
        </>
      ) : (
        visible && (
          <>
            <p className="muted">
              Capture your microphone and Discord through system audio. System audio includes other
              audible apps. Transcription runs locally after recording.
            </p>
            <div className="two-cols">
              <label>
                Microphone
                <select value={device} onChange={(e) => choose({ device: e.target.value })}>
                  <option value="">Default microphone</option>
                  {devices
                    .filter((d) => d.deviceId !== 'default')
                    .map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Microphone ${i + 1}`}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Capture
                <select
                  value={system ? 'system' : 'mic'}
                  onChange={(e) => choose({ system: e.target.value === 'system' })}
                >
                  <option value="system">Microphone + system audio (Discord)</option>
                  <option value="mic">Microphone only</option>
                </select>
              </label>
            </div>
            <label className="check-label">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />{' '}
              Everyone participating agrees to this recording.
            </label>
            <div className="recorder-actions">
              <button className="button primary" disabled={!consent || pending} onClick={start}>
                <Mic size={15} />
                {pending ? 'Starting…' : 'Start recording'}
              </button>
              <button
                className="button"
                disabled={pending}
                onClick={() =>
                  action(async () => {
                    await api('import', { campaignId: campaign.id, sessionId });
                  })
                }
              >
                <Upload size={15} /> Import audio
              </button>
              <span
                className="tiny muted"
                title={speechReady || !speechFolder ? undefined : speechFolder}
              >
                {speechReady
                  ? 'Local speech model ready'
                  : speechFolder
                    ? 'Speech runtime not found. Put the Waypoint-Speech folder at ' + speechFolder
                    : 'Speech runtime not found'}
              </span>
            </div>
          </>
        )
      )}
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {visible && (
        <div className="recording-list">
          {recordings.map((r) => (
            <article className="memory-thread" key={r.id}>
              <div className="section-title">
                <strong>{r.title}</strong>
                <small>
                  {r.state} · {(r.bytes / 1024 / 1024).toFixed(1)} MB
                </small>
              </div>
              <small>
                {new Date(r.created).toLocaleString()} · {r.markers.length}{' '}
                {r.markers.length === 1 ? 'bookmark' : 'bookmarks'}
              </small>
              <div className="recorder-actions">
                <button
                  className="text-button"
                  disabled={r.state === 'recording'}
                  onClick={() => setReview(r.id)}
                >
                  Listen & review
                </button>
                <button
                  className="text-button"
                  onClick={() =>
                    action(async () => {
                      await api('open', { id: r.id });
                    })
                  }
                >
                  Open in audio app
                </button>
                <button
                  className="text-button"
                  disabled={
                    !!active ||
                    !speechReady ||
                    Object.values(jobs).some((j) => j.state === 'transcribing')
                  }
                  onClick={() =>
                    action(async () => {
                      await api('transcribe', {
                        id: r.id,
                        vocabulary: memoryOf(campaign)
                          .pages.map((p) => p.title)
                          .join(', '),
                      });
                    })
                  }
                >
                  Transcribe locally
                </button>
                <button className="text-button" onClick={() => action(() => addTranscript(r))}>
                  <FileText size={14} /> Add transcript to journal
                </button>
              </div>
              {review === r.id && (
                <TranscriptReview
                  key={r.id}
                  id={r.id}
                  markers={r.markers}
                  api={api}
                  onSaved={() =>
                    setNotice(
                      'Saved transcript corrections. Use Add transcript to journal to import the saved revision.',
                    )
                  }
                />
              )}{' '}
              {jobs[r.id] && (
                <p className="tiny">
                  {jobs[r.id].state} · {count(jobs[r.id].segments, 'segment')} {jobs[r.id].error}
                </p>
              )}
              {jobs[r.id]?.state === 'transcribing' && (
                <button
                  className="text-button"
                  onClick={() =>
                    action(async () => {
                      await api('cancel', {});
                    })
                  }
                >
                  Stop transcription
                </button>
              )}
              {r.markers.length > 0 && (
                <details>
                  <summary>Bookmarks</summary>
                  {r.markers.map((marker, i) => (
                    <p key={i}>
                      {stamp(marker.seconds)} · {marker.label}
                    </p>
                  ))}
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </details>
  );
  return tile ? createPortal(panel, slot) : panel;
}
