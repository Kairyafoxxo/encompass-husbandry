import { useState } from 'react';
import { db } from '../db';
import { exportBackup, exportCsv, importBackup } from '../export';
import { PhotoPicker, useToast } from '../components/ui';
import { requestTiltPermission } from '../tilt';
import type { Data } from '../useData';

export function Settings({ data }: { data: Data }) {
  const toast = useToast();
  const [name, setName] = useState(data.profile.name);
  const [tilt, setTilt] = useState<'idle' | 'on' | 'off'>('idle');

  return (
    <main className="screen" style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
      <h1>Settings</h1>

      <section className="card stack" aria-label="Profile">
        <h3>Your profile</h3>
        <PhotoPicker value={data.profile.photo} label="Profile photo" onChange={(photo) => db.profile.put({ ...data.profile, photo })} />
        <label className="field">Name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => db.profile.put({ ...data.profile, name: name.trim() })} placeholder="Shown on everything you log" />
        </label>
      </section>

      <section className="card stack" aria-label="Sync">
        <h3>Sync with your partner</h3>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
          Right now everything is saved on this device and works offline. Sharing a live collection with your partner arrives in the next update.
          Until then, use a backup file to move your data between devices.
        </p>
      </section>

      <section className="card stack" aria-label="Your data">
        <h3>Your data</h3>
        <button className="btn ghost block" onClick={() => exportCsv()}>Export spreadsheets (CSV)</button>
        <button className="btn ghost block" onClick={() => exportBackup()}>Download a full backup</button>
        <label className="btn ghost block" style={{ cursor: 'pointer' }}>
          Restore from a backup
          <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const r = await importBackup(f);
              toast(`Restored ${r.animals} animals and ${r.events} log entries`);
            } catch (err) {
              toast((err as Error).message || 'That file could not be read');
            }
          }} />
        </label>
      </section>

      <section className="card stack" aria-label="Shimmer">
        <h3>Tilt shimmer</h3>
        <p className="muted" style={{ fontSize: 14 }}>Lets the shimmer follow your phone as you move it.</p>
        <button className="btn primary iri tex" onClick={async () => setTilt((await requestTiltPermission()) ? 'on' : 'off')}>
          {tilt === 'on' ? 'Tilt is on' : tilt === 'off' ? 'Not allowed on this device' : 'Turn on tilt shimmer'}
        </button>
      </section>

      <p className="faint" style={{ fontSize: 12, textAlign: 'center' }}>Encompass Husbandry · version 0.1</p>
    </main>
  );
}
