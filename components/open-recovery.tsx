'use client';
import { useRef, useState } from 'react';
import { FolderOpen, Upload } from 'lucide-react';
import { wholeBackup, type BackupStatus } from '../lib/backup';
import { appFetch } from '../lib/transport';
import BackupSettings from './backup-settings';
import RestorePoints from './restore-points';

// On the opening screen when the saved campaigns could not be read, so there is always a way back in: a restore point, a
// copy the automatic backup made, or a backup from a file.
export default function OpenRecovery({ onOpen }: { onOpen: (data: unknown) => void }) {
  const [problem, setProblem] = useState(''),
    [backup, setBackup] = useState<BackupStatus | null>(null);
  const file = useRef<HTMLInputElement>(null);
  async function open(read: () => unknown) {
    setProblem('');
    try {
      onOpen(await read());
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'That copy could not be opened.');
    }
  }
  return (
    <section className="paper open-recovery">
      <h2>Open an earlier copy</h2>
      <p>
        Carry on from a restore point below, or from a backup you exported. Nothing is replaced
        until one opens.
      </p>
      {problem && (
        <p className="error-text" role="alert">
          {problem}
        </p>
      )}
      <div className="modal-actions">
        <button className="button primary" onClick={() => file.current?.click()}>
          <Upload size={16} /> Open a backup file
        </button>
        <button
          className="button"
          onClick={() => void appFetch('/api/open-data', { method: 'POST' })}
        >
          <FolderOpen size={16} /> Show the data folder
        </button>
      </div>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked)
            void open(async () => (await wholeBackup(JSON.parse(await picked.text()))).document);
        }}
      />
      <RestorePoints
        opening
        disabled={false}
        onRestore={(data) => void open(() => data)}
        onError={setProblem}
        onNotice={setProblem}
      />
      <BackupSettings
        opening
        status={backup}
        onStatus={setBackup}
        disabled={false}
        onRestore={(data) => void open(() => data)}
        onError={setProblem}
        onNotice={setProblem}
      />
    </section>
  );
}
