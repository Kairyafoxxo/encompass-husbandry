import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { db, newId, type Animal } from '../db';
import { BackIcon, PlusIcon, QrIcon } from '../components/Icons';
import { AnimalAvatar, useToast } from '../components/ui';
import { agoLabel, latest } from '../schedule';
import type { Data } from '../useData';

export function Racks({ data }: { data: Data }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [tubs, setTubs] = useState(6);
  const [adding, setAdding] = useState(false);

  async function addRack() {
    if (!name.trim()) return;
    await db.racks.add({ id: newId(), name: name.trim(), tubs, cleanIntervalDays: 7, createdAt: Date.now() });
    toast(`${name.trim()} added`);
    setName('');
    setAdding(false);
  }

  return (
    <main className="screen">
      <div className="spread">
        <h1>Racks</h1>
        <div className="row" style={{ gap: 8 }}>
          <Link to="/labels" className="btn small ghost"><QrIcon size={18} /> QR labels</Link>
          <button className="btn small primary iri tex" onClick={() => setAdding(true)}><PlusIcon size={18} /> Rack</button>
        </div>
      </div>

      {adding && (
        <div className="card stack">
          <label className="field">Rack name<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rack A" autoFocus /></label>
          <label className="field">Number of tubs<input className="input" type="number" min={1} max={60} inputMode="numeric" value={tubs} onChange={(e) => setTubs(Math.max(1, Number(e.target.value) || 1))} /></label>
          <div className="row"><button className="btn primary iri tex" onClick={addRack}>Add rack</button><button className="btn text" onClick={() => setAdding(false)}>Cancel</button></div>
        </div>
      )}

      {data.racks.length === 0 && !adding && (
        <div className="card plain empty">
          <h3>No racks yet</h3>
          <p className="muted">Add a rack to see every tub at a glance and get cleaning reminders.</p>
        </div>
      )}

      {data.racks.map((r) => {
        const inRack = data.animals.filter((a) => a.rackId === r.id && !a.archived);
        const lastClean = latest(data.events, ['clean'], (e) => e.rackId === r.id);
        const byTub = (n: number): Animal | undefined => inRack.find((a) => a.tub === n);
        return (
          <section key={r.id} className="card stack" aria-label={r.name}>
            <div className="spread">
              <div>
                <h2 style={{ fontSize: 20 }}>{r.name}</h2>
                <p className="faint" style={{ fontSize: 13 }}>Cleaned {agoLabel(lastClean?.at).toLowerCase()} · every {r.cleanIntervalDays} days</p>
              </div>
              <button className="btn text small" onClick={() => { if (window.confirm(`Delete ${r.name}? Animals stay, they just lose their rack.`)) { db.racks.delete(r.id); inRack.forEach((a) => db.animals.update(a.id, { rackId: undefined, tub: undefined })); } }}>Delete</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
              {Array.from({ length: r.tubs }, (_, i) => i + 1).map((n) => {
                const a = byTub(n);
                return a ? (
                  <Link key={n} to={`/animal/${a.id}`} className="glass tex" style={{ borderRadius: 16, padding: 10, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AnimalAvatar animal={a} size={34} />
                    <span><span style={{ display: 'block', fontSize: 11, opacity: 0.8 }}>Tub {n}</span><span style={{ fontWeight: 700, fontSize: 14 }}>{a.name}</span></span>
                  </Link>
                ) : (
                  <div key={n} style={{ borderRadius: 16, padding: 10, border: '1px dashed var(--line)', color: 'var(--dim)', fontSize: 13 }}>Tub {n}<br />Empty</div>
                );
              })}
            </div>
            {inRack.filter((a) => !a.tub || a.tub > r.tubs).length > 0 && (
              <p className="faint" style={{ fontSize: 13 }}>Also on this rack: {inRack.filter((a) => !a.tub || a.tub > r.tubs).map((a) => a.name).join(', ')}</p>
            )}
          </section>
        );
      })}
    </main>
  );
}

/** Printable QR labels. Scanning one with any phone camera opens that animal in the app. */
export function Labels({ data }: { data: Data }) {
  const [codes, setCodes] = useState<Record<string, string>>({});
  const live = data.animals.filter((a) => !a.archived);
  useEffect(() => {
    const base = window.location.href.split('#')[0];
    Promise.all(live.map(async (a) => [a.id, await QRCode.toDataURL(`${base}#/animal/${a.id}`, { margin: 1, width: 240 })] as const)).then((pairs) =>
      setCodes(Object.fromEntries(pairs))
    );
  }, [live.map((a) => a.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const rackName = (id?: string) => data.racks.find((r) => r.id === id)?.name;

  return (
    <main className="screen">
      <div className="spread no-print">
        <div className="row">
          <Link to="/racks" className="icon-btn" aria-label="Back"><BackIcon size={18} /></Link>
          <h1 style={{ fontSize: 28 }}>QR labels</h1>
        </div>
        <button className="btn small primary iri tex" onClick={() => window.print()}>Print</button>
      </div>
      <p className="muted no-print">Stick one on each tub. Scanning it with your phone camera opens that animal.</p>
      <div className="labels">
        {live.map((a) => (
          <div key={a.id} className="label-card">
            {codes[a.id] && <img src={codes[a.id]} alt={`QR code for ${a.name}`} />}
            <div>
              <p style={{ fontWeight: 800, fontSize: 16 }}>{a.name}</p>
              <p style={{ fontSize: 12 }}>{a.species}</p>
              {a.morph && <p style={{ fontSize: 12 }}>{a.morph}</p>}
              {a.rackId && <p style={{ fontSize: 12 }}>{rackName(a.rackId)}{a.tub ? ` · Tub ${a.tub}` : ''}</p>}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
