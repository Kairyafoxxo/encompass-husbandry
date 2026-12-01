import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, logEvent, type EventType } from '../db';
import { CloseIcon } from './Icons';
import { AnimalAvatar, useToast } from './ui';

const TYPES: { type: EventType; label: string }[] = [
  { type: 'feed', label: 'Fed' },
  { type: 'refusal', label: 'Refused' },
  { type: 'weight', label: 'Weight' },
  { type: 'opaque', label: 'In shed' },
  { type: 'shed', label: 'Shed done' },
  { type: 'clean', label: 'Cleaned' },
  { type: 'health', label: 'Health' },
  { type: 'note', label: 'Note' }
];

export function LogSheet({ animalId, initialType = 'feed', onClose }: { animalId?: string; initialType?: EventType; onClose: () => void }) {
  const animals = useLiveQuery(() => db.animals.filter((a) => !a.archived).sortBy('name'), []) ?? [];
  const racks = useLiveQuery(() => db.racks.toArray(), []) ?? [];
  const toast = useToast();
  const [aid, setAid] = useState<string | undefined>(animalId);
  const [type, setType] = useState<EventType>(initialType);
  const animal = useMemo(() => animals.find((a) => a.id === aid), [animals, aid]);
  const [prey, setPrey] = useState('');
  const [count, setCount] = useState(1);
  const [grams, setGrams] = useState('');
  const [note, setNote] = useState('');
  const [rackId, setRackId] = useState<string | undefined>(animal?.rackId);

  useEffect(() => {
    if (!aid && animals.length) setAid(animals[0].id);
  }, [animals, aid]);
  useEffect(() => {
    if (animal) {
      setPrey(animal.preyDefault);
      setRackId(animal.rackId ?? racks[0]?.id);
    }
  }, [animal, racks]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isRack = type === 'clean';
  const canSave = isRack ? !!rackId : !!aid && (type !== 'weight' || Number(grams) > 0);

  async function save() {
    if (!canSave) return;
    const ev = await logEvent({
      type,
      animalId: isRack ? undefined : aid,
      rackId: isRack ? rackId : undefined,
      prey: type === 'feed' || type === 'refusal' ? prey : undefined,
      count: type === 'feed' ? count : undefined,
      grams: type === 'weight' ? Number(grams) : undefined,
      note: note || undefined
    });
    const label = TYPES.find((t) => t.type === type)!.label;
    const who = isRack ? racks.find((r) => r.id === rackId)?.name : animal?.name;
    toast(`${label}: ${who ?? ''}`, () => db.events.delete(ev.id));
    onClose();
  }

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Log an event" onClick={(e) => e.stopPropagation()}>
        <span className="grabber" />
        <div className="spread">
          <h2>{isRack ? 'Log for a rack' : animal ? `Log for ${animal.name}` : 'Log'}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><CloseIcon size={18} /></button>
        </div>

        {!isRack && animals.length > 0 && (
          <div className="chips" role="radiogroup" aria-label="Animal">
            {animals.map((a) => (
              <button key={a.id} role="radio" aria-checked={a.id === aid} className={`chip ${a.id === aid ? 'on iri tex' : ''}`} onClick={() => setAid(a.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 4 }}>
                <AnimalAvatar animal={a} size={32} />
                {a.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid3" role="radiogroup" aria-label="What happened">
          {TYPES.map((t) => (
            <button key={t.type} role="radio" aria-checked={t.type === type} className={`chip ${t.type === type ? 'on iri tex' : ''}`} style={{ height: 50, borderRadius: 16 }} onClick={() => setType(t.type)}>
              {t.label}
            </button>
          ))}
        </div>

        {(type === 'feed' || type === 'refusal') && (
          <div className="row">
            <label className="field" style={{ flex: 1 }}>
              Prey
              <input className="input" value={prey} onChange={(e) => setPrey(e.target.value)} placeholder="e.g. Medium rat" />
            </label>
            {type === 'feed' && (
              <label className="field" style={{ width: 96 }}>
                How many
                <input className="input" type="number" min={1} inputMode="numeric" value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))} />
              </label>
            )}
          </div>
        )}

        {type === 'weight' && (
          <label className="field">
            Weight in grams
            <input className="input" type="number" inputMode="decimal" min={0} value={grams} onChange={(e) => setGrams(e.target.value)} placeholder="e.g. 1420" autoFocus />
          </label>
        )}

        {isRack && (
          racks.length ? (
            <div className="chips wrap" role="radiogroup" aria-label="Rack">
              {racks.map((r) => (
                <button key={r.id} role="radio" aria-checked={r.id === rackId} className={`chip ${r.id === rackId ? 'on iri tex' : ''}`} onClick={() => setRackId(r.id)}>{r.name}</button>
              ))}
            </div>
          ) : (
            <p className="muted">Add a rack on the Racks tab first.</p>
          )
        )}

        <label className="field">
          Note (optional)
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={type === 'health' ? 'What did you notice?' : 'Anything worth remembering'} />
        </label>

        <button className="btn primary block iri tex" disabled={!canSave} onClick={save} style={{ opacity: canSave ? 1 : 0.5 }}>
          Save
        </button>
      </div>
    </div>
  );
}
