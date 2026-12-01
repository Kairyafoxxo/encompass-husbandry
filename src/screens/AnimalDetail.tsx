import { Link, useNavigate, useParams } from 'react-router-dom';
import { db, type CareEvent, type EventType } from '../db';
import { BackIcon, EditIcon } from '../components/Icons';
import { AnimalAvatar } from '../components/ui';
import { agoLabel, inShed, latest, nextFeedDue } from '../schedule';
import type { Data } from '../useData';

const LABEL: Record<EventType, string> = {
  feed: 'Fed', refusal: 'Refused', weight: 'Weighed', opaque: 'Went into shed', shed: 'Shed complete', clean: 'Cleaned', health: 'Health check', note: 'Note'
};
const DOT: Record<EventType, string> = {
  feed: '#F0A86B', refusal: '#8E8471', weight: '#7FF0CF', opaque: '#7FB8FF', shed: '#7FB8FF', clean: '#D98BF2', health: '#F6D27A', note: '#D8CDB6'
};

function describe(e: CareEvent) {
  if (e.type === 'feed') return [e.count && e.count > 1 ? `${e.count} × ` : '', e.prey].join('') || 'Meal';
  if (e.type === 'refusal') return e.prey ? `Offered ${e.prey}` : 'Didn’t eat';
  if (e.type === 'weight') return `${e.grams?.toLocaleString()} g`;
  return e.note ?? '';
}

function WeightChart({ events }: { events: CareEvent[] }) {
  const w = events.filter((e) => e.type === 'weight' && e.grams).sort((a, b) => a.at - b.at);
  if (w.length < 2) return <p className="muted" style={{ fontSize: 14 }}>Log two or more weigh-ins to see a growth chart.</p>;
  const feeds = events.filter((e) => e.type === 'feed');
  const t0 = w[0].at, t1 = w[w.length - 1].at;
  const g = w.map((e) => e.grams!);
  const lo = Math.min(...g), hi = Math.max(...g);
  const W = 320, H = 110;
  const x = (t: number) => 6 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 12);
  const y = (v: number) => H - 12 - ((v - lo) / Math.max(1, hi - lo)) * (H - 24);
  const change = g[g.length - 1] - g[0];
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="spread">
        <h3 style={{ fontFamily: 'Inter, sans-serif', fontSize: 15, fontWeight: 600 }}>Weight</h3>
        <span className="iri-text" style={{ fontWeight: 800 }}>{change >= 0 ? '+' : ''}{change.toLocaleString()} g</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Weight went from ${g[0]} g to ${g[g.length - 1]} g`}>
        <defs>
          <linearGradient id="wline" x1="0" x2="1"><stop offset="0" stopColor="#F6D27A" /><stop offset="0.5" stopColor="#D98BF2" /><stop offset="1" stopColor="#7FF0CF" /></linearGradient>
        </defs>
        {[0.15, 0.5, 0.85].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgba(255,255,255,0.08)" />)}
        <polyline points={w.map((e) => `${x(e.at)},${y(e.grams!)}`).join(' ')} fill="none" stroke="url(#wline)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {feeds.filter((f) => f.at >= t0 && f.at <= t1).map((f) => <circle key={f.id} cx={x(f.at)} cy={H - 3} r="2.4" fill="#F0A86B" />)}
      </svg>
      <div className="row faint" style={{ fontSize: 12, gap: 14 }}>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 12, height: 3, borderRadius: 2 }} className="iri" />Weight</span>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 6, height: 6, borderRadius: 3, background: '#F0A86B' }} />Feeding</span>
      </div>
    </div>
  );
}

export function AnimalDetail({ data, openLog }: { data: Data; openLog: (id?: string, type?: EventType) => void }) {
  const { id } = useParams();
  const nav = useNavigate();
  const a = data.animals.find((x) => x.id === id);
  if (!data.loaded) return null;
  if (!a) return <main className="screen"><p>That animal wasn't found.</p><Link to="/animals">Back to animals</Link></main>;
  const mine = data.events.filter((e) => e.animalId === a.id).sort((x, y) => y.at - x.at);
  const lastW = latest(mine, ['weight']);
  const lastFed = latest(mine, ['feed']);
  const lastShed = latest(mine, ['shed']);
  const due = nextFeedDue(a, data.events);
  const rack = data.racks.find((r) => r.id === a.rackId);

  return (
    <main className="screen">
      <div className="spread">
        <button className="icon-btn" aria-label="Back" onClick={() => nav(-1)}><BackIcon size={18} /></button>
        <Link to={`/animal/${a.id}/edit`} className="icon-btn" aria-label="Edit animal"><EditIcon size={18} /></Link>
      </div>
      <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <AnimalAvatar animal={a} size={148} />
        <div>
          <h1>{a.name}</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            {[a.species, a.morph, a.sex !== 'unknown' ? a.sex[0].toUpperCase() + a.sex.slice(1) : '', a.hatchDate ? `hatched ${a.hatchDate.slice(0, 4)}` : ''].filter(Boolean).join(' · ')}
          </p>
          {rack && <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>{rack.name}{a.tub ? ` · Tub ${a.tub}` : ''}</p>}
        </div>
      </div>
      <div className="grid3">
        <div className="card"><p className="faint" style={{ fontSize: 12 }}>Weight</p><p className="display" style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{lastW ? `${lastW.grams?.toLocaleString()} g` : '—'}</p></div>
        <div className="card"><p className="faint" style={{ fontSize: 12 }}>Last fed</p><p className="display" style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{agoLabel(lastFed?.at)}</p></div>
        <div className="card"><p className="faint" style={{ fontSize: 12 }}>Last shed</p><p className="display" style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{agoLabel(lastShed?.at)}</p></div>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        {inShed(a, data.events) ? 'In shed: feeding is paused until you log the shed.' : due !== null ? `Next feeding: ${new Date(due).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} · every ${a.feedIntervalDays} days` : ''}
      </p>
      <button className="btn primary block iri tex" onClick={() => openLog(a.id, 'feed')}>Log for {a.name}</button>
      <div className="card"><WeightChart events={mine} /></div>
      <section className="card plain stack" style={{ gap: 0, padding: '4px 16px' }} aria-label="History">
        {mine.length === 0 && <p className="muted" style={{ padding: '14px 0' }}>No history yet.</p>}
        {mine.map((e) => (
          <div key={e.id} className="row" style={{ padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, background: DOT[e.type], flex: 'none' }} />
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 600 }}>{LABEL[e.type]}</p>
              <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>{[describe(e), e.by ? `by ${e.by}` : ''].filter(Boolean).join(' · ')}</p>
            </div>
            <span className="faint" style={{ fontSize: 13 }}>{new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            <button className="btn text small" aria-label={`Delete ${LABEL[e.type]} entry`} onClick={() => { if (window.confirm('Delete this entry?')) db.events.delete(e.id); }}>Delete</button>
          </div>
        ))}
      </section>
    </main>
  );
}
