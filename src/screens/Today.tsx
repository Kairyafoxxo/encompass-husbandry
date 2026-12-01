import { Link } from 'react-router-dom';
import { db, logEvent, type EventType } from '../db';
import { CheckIcon } from '../components/Icons';
import { ProfileAvatar, ProgressRing, TaskIcon, useToast } from '../components/ui';
import { doneToday, dueToday, weekCounts, type DueTask } from '../schedule';
import type { Data } from '../useData';

const dayName = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'short' });

function taskText(t: DueTask) {
  if (t.kind === 'feed') return { title: `Feed ${t.animal!.name}`, detail: t.animal!.preyDefault || 'Usual meal' };
  if (t.kind === 'weigh') return { title: `Weigh ${t.animal!.name}`, detail: 'Weigh-in' };
  return { title: `Clean ${t.rack!.name}`, detail: `${t.rack!.tubs} tubs, fresh water` };
}

export function Today({ data, openLog }: { data: Data; openLog: (animalId?: string, type?: EventType) => void }) {
  const { animals, racks, events, profile } = data;
  const toast = useToast();
  const now = Date.now();
  const due = dueToday(animals, racks, events, now);
  const done = doneToday(events, now);
  const total = done + due.length;
  const week = weekCounts(animals, racks, events, now);
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  async function complete(t: DueTask) {
    if (t.kind === 'weigh') {
      openLog(t.animal!.id, 'weight');
      return;
    }
    const ev =
      t.kind === 'feed'
        ? await logEvent({ type: 'feed', animalId: t.animal!.id, prey: t.animal!.preyDefault, count: 1 })
        : await logEvent({ type: 'clean', rackId: t.rack!.id });
    toast(`${taskText(t).title}: done`, () => db.events.delete(ev.id));
  }

  return (
    <main className="screen">
      <div className="spread">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>Today</h1>
          <p className="faint" style={{ marginTop: 2 }}>{greeting}{profile.name ? `, ${profile.name}` : ''}</p>
        </div>
        <Link to="/settings" aria-label="Your profile"><ProfileAvatar photo={profile.photo} name={profile.name} /></Link>
      </div>

      <section className="bubble" aria-label="Progress">
        <div className="row" style={{ gap: 16 }}>
          <ProgressRing done={done} total={total} />
          <div>
            <h2 style={{ color: 'var(--ink-bright)' }}>{total === 0 ? 'All clear' : `${done} of ${total} done`}</h2>
            <p style={{ color: '#eadfc8', fontWeight: 600, fontSize: 14, marginTop: 2 }}>
              {due.length === 0 ? 'Nothing else due today' : `${due.length} left today`}
            </p>
          </div>
        </div>
      </section>

      {animals.length === 0 ? (
        <div className="card plain empty">
          <h3>Add your first animal</h3>
          <p className="muted">Feedings, weigh-ins and cleanings show up here once you have animals.</p>
          <Link to="/new" className="btn primary iri tex">Add an animal</Link>
        </div>
      ) : (
        <section className="stack" aria-label="Due today">
          <h3 className="faint" style={{ fontSize: 15 }}>Due today</h3>
          {due.length === 0 && <p className="muted">You're all caught up.</p>}
          {due.map((t) => {
            const { title, detail } = taskText(t);
            return (
              <div key={t.key} className="card row">
                <TaskIcon kind={t.kind} animal={t.animal} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  {t.animal ? (
                    <Link to={`/animal/${t.animal.id}`} style={{ color: 'var(--ink)', textDecoration: 'none' }}><h3 style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: 16 }}>{title}</h3></Link>
                  ) : (
                    <h3 style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: 16 }}>{title}</h3>
                  )}
                  <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>
                    {detail}
                    {t.overdueDays > 0 && <span className="pill due" style={{ marginLeft: 8 }}>{t.overdueDays}d late</span>}
                  </p>
                </div>
                <button className="check" aria-label={`Mark done: ${title}`} onClick={() => complete(t)}>
                  <CheckIcon size={18} style={{ opacity: 0 }} />
                </button>
              </div>
            );
          })}
        </section>
      )}

      <section className="stack" aria-label="This week">
        <h3 className="faint" style={{ fontSize: 15 }}>This week</h3>
        <div className="card plain" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center' }}>
          {week.map((d, i) => (
            <div key={d.date} className={i === 0 ? 'iri tex' : ''} style={{ borderRadius: 12, padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 2, color: i === 0 ? undefined : 'var(--faint)' }}>
              <span style={{ fontSize: 11, fontWeight: 700 }}>{dayName(d.date)}</span>
              <span className="display" style={{ fontSize: 17, fontWeight: 800 }}>{new Date(d.date).getDate()}</span>
              <span style={{ fontSize: 11 }}>{d.count ? `${d.count} due` : 'free'}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
