import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusIcon, SearchIcon } from '../components/Icons';
import { AnimalAvatar } from '../components/ui';
import { agoLabel, inShed, latest, nextFeedDue, endOfDay } from '../schedule';
import type { Animal } from '../db';
import type { Data } from '../useData';

function status(a: Animal, data: Data) {
  const ev = data.events;
  if (inShed(a, ev)) return { text: 'In shed', cls: 'shed' };
  const due = nextFeedDue(a, ev);
  const last = latest(ev, ['feed', 'refusal'], (e) => e.animalId === a.id);
  if (last?.type === 'refusal') return { text: 'Refused last meal', cls: 'refused' };
  if (due !== null && due <= endOfDay(Date.now())) return { text: 'Feed today', cls: 'due' };
  return { text: last ? `Fed ${agoLabel(last.at).toLowerCase()}` : 'Not fed yet', cls: 'ok' };
}

export function Animals({ data }: { data: Data }) {
  const [q, setQ] = useState('');
  const [species, setSpecies] = useState('All');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const live = data.animals.filter((a) => !a.archived);
  const speciesList = useMemo(() => ['All', ...Array.from(new Set(live.map((a) => a.species)))], [live]);
  const rackName = (id?: string) => data.racks.find((r) => r.id === id)?.name;
  const shown = live.filter((a) => {
    if (species !== 'All' && a.species !== species) return false;
    const hay = `${a.name} ${a.species} ${a.morph} ${rackName(a.rackId) ?? ''}`.toLowerCase();
    return hay.includes(q.trim().toLowerCase());
  });

  return (
    <main className="screen">
      <div className="spread">
        <h1>Animals</h1>
        <Link to="/new" className="btn small primary iri tex" aria-label="Add an animal"><PlusIcon size={18} /> Add</Link>
      </div>
      <label className="input row" style={{ gap: 10 }}>
        <SearchIcon size={18} />
        <span className="sr-only">Search animals</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, morph, rack" style={{ border: 'none', outline: 'none', background: 'transparent', flex: 1, fontSize: 16, color: 'var(--ink)' }} />
      </label>
      <div className="spread">
        <div className="chips" style={{ flex: 1 }}>
          {speciesList.map((s) => (
            <button key={s} className={`chip ${s === species ? 'on iri tex' : ''}`} onClick={() => setSpecies(s)}>
              {s === 'All' ? `All ${live.length}` : s}
            </button>
          ))}
        </div>
        <button className="chip" onClick={() => setView(view === 'grid' ? 'table' : 'grid')} aria-label={view === 'grid' ? 'Show as table' : 'Show as grid'}>
          {view === 'grid' ? 'Table' : 'Grid'}
        </button>
      </div>

      {live.length === 0 && (
        <div className="card plain empty">
          <h3>No animals yet</h3>
          <Link to="/new" className="btn primary iri tex">Add your first animal</Link>
        </div>
      )}

      {view === 'grid' ? (
        <div className="grid2">
          {shown.map((a) => {
            const st = status(a, data);
            return (
              <Link key={a.id} to={`/animal/${a.id}`} className="card" style={{ textDecoration: 'none', color: 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 16, textAlign: 'center' }}>
                <AnimalAvatar animal={a} size={88} />
                <div>
                  <h3 style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600 }}>{a.name}</h3>
                  <p className="faint" style={{ fontSize: 12, marginTop: 2 }}>{a.species}{a.morph ? ` · ${a.morph}` : ''}</p>
                </div>
                <span className={`pill ${st.cls}`}>{st.text}</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="card plain" style={{ overflowX: 'auto', padding: 0 }}>
          <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--faint)', fontSize: 12 }}>
                <th style={{ padding: 12 }}>Name</th><th>Species</th><th>Morph</th><th>Rack</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => {
                const st = status(a, data);
                return (
                  <tr key={a.id} style={{ borderTop: '1px solid var(--line)' }}>
                    <td style={{ padding: 12 }}><Link to={`/animal/${a.id}`} style={{ color: 'var(--ink)', fontWeight: 600 }}>{a.name}</Link></td>
                    <td>{a.species}</td>
                    <td>{a.morph}</td>
                    <td>{rackName(a.rackId) ? `${rackName(a.rackId)}${a.tub ? ` · ${a.tub}` : ''}` : ''}</td>
                    <td><span className={`pill ${st.cls}`}>{st.text}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
