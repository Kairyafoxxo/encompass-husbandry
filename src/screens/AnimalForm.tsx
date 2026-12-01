import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db, newId, SPECIES, SPECIES_PRESETS, type Animal, type Sex } from '../db';
import { BackIcon } from '../components/Icons';
import { PhotoPicker, useToast } from '../components/ui';
import type { Data } from '../useData';

const blank = (): Animal => ({
  id: newId(),
  name: '',
  species: 'Reticulated python',
  morph: '',
  sex: 'unknown',
  feedIntervalDays: SPECIES_PRESETS['Reticulated python'].feed,
  weighIntervalDays: 30,
  preyDefault: SPECIES_PRESETS['Reticulated python'].prey,
  notes: '',
  createdAt: Date.now()
});

export function AnimalForm({ data }: { data: Data }) {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const existing = data.animals.find((a) => a.id === id);
  const [a, setA] = useState<Animal>(existing ?? blank());
  useEffect(() => { if (existing) setA(existing); }, [existing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof Animal>(k: K, v: Animal[K]) => setA((p) => ({ ...p, [k]: v }));

  function pickSpecies(s: string) {
    const p = SPECIES_PRESETS[s];
    setA((prev) => ({ ...prev, species: s, feedIntervalDays: p?.feed ?? prev.feedIntervalDays, preyDefault: p?.prey || prev.preyDefault }));
  }

  async function save() {
    if (!a.name.trim()) return;
    await db.animals.put({ ...a, name: a.name.trim() });
    toast(existing ? 'Saved' : `${a.name} added`);
    nav(`/animal/${a.id}`, { replace: true });
  }

  async function archive() {
    if (!existing || !window.confirm(`Archive ${existing.name}? Their history is kept.`)) return;
    await db.animals.update(existing.id, { archived: true });
    nav('/animals', { replace: true });
  }

  const rack = data.racks.find((r) => r.id === a.rackId);

  return (
    <main className="screen" style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
      <div className="row">
        <button className="icon-btn" aria-label="Back" onClick={() => nav(-1)}><BackIcon size={18} /></button>
        <h1 style={{ fontSize: 28 }}>{existing ? `Edit ${existing.name}` : 'New animal'}</h1>
      </div>
      <PhotoPicker value={a.photo} onChange={(v) => set('photo', v)} />
      <label className="field">Name<input className="input" value={a.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Goldie" required /></label>
      <div className="field">Species
        <div className="chips wrap">
          {SPECIES.map((s) => <button type="button" key={s} className={`chip ${s === a.species ? 'on iri tex' : ''}`} onClick={() => pickSpecies(s)}>{s}</button>)}
        </div>
      </div>
      <label className="field">Morph / genetics<input className="input" value={a.morph} onChange={(e) => set('morph', e.target.value)} placeholder="e.g. Golden Child, het Albino" /></label>
      <div className="field">Sex
        <div className="chips">
          {(['female', 'male', 'unknown'] as Sex[]).map((s) => <button type="button" key={s} className={`chip ${s === a.sex ? 'on iri tex' : ''}`} onClick={() => set('sex', s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}
        </div>
      </div>
      <label className="field">Hatch date<input className="input" type="date" value={a.hatchDate ?? ''} onChange={(e) => set('hatchDate', e.target.value || undefined)} /></label>
      <div className="row">
        <label className="field" style={{ flex: 1 }}>Feed every (days)<input className="input" type="number" min={1} inputMode="numeric" value={a.feedIntervalDays} onChange={(e) => set('feedIntervalDays', Math.max(1, Number(e.target.value) || 1))} /></label>
        <label className="field" style={{ flex: 1 }}>Weigh every (days)<input className="input" type="number" min={1} inputMode="numeric" value={a.weighIntervalDays} onChange={(e) => set('weighIntervalDays', Math.max(1, Number(e.target.value) || 1))} /></label>
      </div>
      <label className="field">Usual meal<input className="input" value={a.preyDefault} onChange={(e) => set('preyDefault', e.target.value)} placeholder="e.g. Medium rat" /></label>
      <div className="row">
        <label className="field" style={{ flex: 1 }}>Rack
          <select className="input" value={a.rackId ?? ''} onChange={(e) => set('rackId', e.target.value || undefined)}>
            <option value="">None</option>
            {data.racks.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="field" style={{ width: 110 }}>Tub
          <input className="input" type="number" min={1} max={rack?.tubs} inputMode="numeric" value={a.tub ?? ''} onChange={(e) => set('tub', e.target.value ? Number(e.target.value) : undefined)} disabled={!a.rackId} />
        </label>
      </div>
      <label className="field">Notes<textarea className="input" value={a.notes} onChange={(e) => set('notes', e.target.value)} /></label>
      <button className="btn primary block iri tex" onClick={save} disabled={!a.name.trim()} style={{ opacity: a.name.trim() ? 1 : 0.5 }}>{existing ? 'Save changes' : 'Add animal'}</button>
      {existing && <button className="btn danger block" onClick={archive}>Archive {existing.name}</button>}
    </main>
  );
}
