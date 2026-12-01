import { DAY, type Animal, type CareEvent, type EventType, type Rack } from './db';

export type TaskKind = 'feed' | 'weigh' | 'clean';

export interface DueTask {
  key: string;
  kind: TaskKind;
  dueAt: number;
  overdueDays: number;
  animal?: Animal;
  rack?: Rack;
}

export const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const endOfDay = (t: number) => startOfDay(t) + DAY - 1;

export function latest(events: CareEvent[], types: EventType[], filter?: (e: CareEvent) => boolean) {
  let best: CareEvent | undefined;
  for (const e of events) {
    if (!types.includes(e.type)) continue;
    if (filter && !filter(e)) continue;
    if (!best || e.at > best.at) best = e;
  }
  return best;
}

/** True when the animal's most recent shed-cycle event is "opaque" (in shed). */
export function inShed(animal: Animal, events: CareEvent[]) {
  const last = latest(events, ['opaque', 'shed'], (e) => e.animalId === animal.id);
  return last?.type === 'opaque';
}

/**
 * When the next feeding is due.
 * - Normally: last meal + the animal's interval.
 * - After a refusal (newer than the last meal): retry after half the interval, at least 2 days.
 * - While in shed: no feeding is due (returns null).
 * - Never fed: due now (from when it was added).
 */
export function nextFeedDue(animal: Animal, events: CareEvent[]): number | null {
  if (inShed(animal, events)) return null;
  const mine = (e: CareEvent) => e.animalId === animal.id;
  const fed = latest(events, ['feed'], mine);
  const refused = latest(events, ['refusal'], mine);
  const interval = Math.max(1, animal.feedIntervalDays) * DAY;
  if (refused && (!fed || refused.at > fed.at)) {
    const retry = Math.max(2, Math.ceil(animal.feedIntervalDays / 2)) * DAY;
    return startOfDay(refused.at) + retry;
  }
  if (fed) return startOfDay(fed.at) + interval;
  return startOfDay(animal.createdAt);
}

export function nextWeighDue(animal: Animal, events: CareEvent[]): number {
  const w = latest(events, ['weight'], (e) => e.animalId === animal.id);
  return startOfDay(w ? w.at : animal.createdAt) + Math.max(1, animal.weighIntervalDays) * DAY;
}

export function nextCleanDue(rack: Rack, events: CareEvent[]): number {
  const c = latest(events, ['clean'], (e) => e.rackId === rack.id);
  return startOfDay(c ? c.at : rack.createdAt) + Math.max(1, rack.cleanIntervalDays) * DAY;
}

/** Every feeding, weigh-in and rack cleaning, with its due date. */
export function allTasks(animals: Animal[], racks: Rack[], events: CareEvent[], now = Date.now()): DueTask[] {
  const today = startOfDay(now);
  const tasks: DueTask[] = [];
  const mk = (t: Omit<DueTask, 'overdueDays'>): DueTask => ({
    ...t,
    overdueDays: Math.max(0, Math.round((today - startOfDay(t.dueAt)) / DAY))
  });
  for (const a of animals) {
    if (a.archived) continue;
    const f = nextFeedDue(a, events);
    if (f !== null) tasks.push(mk({ key: `feed-${a.id}`, kind: 'feed', dueAt: f, animal: a }));
    tasks.push(mk({ key: `weigh-${a.id}`, kind: 'weigh', dueAt: nextWeighDue(a, events), animal: a }));
  }
  for (const r of racks) {
    tasks.push(mk({ key: `clean-${r.id}`, kind: 'clean', dueAt: nextCleanDue(r, events), rack: r }));
  }
  return tasks.sort((x, y) => x.dueAt - y.dueAt);
}

/** Tasks due by the end of today (including overdue). */
export function dueToday(animals: Animal[], racks: Rack[], events: CareEvent[], now = Date.now()) {
  return allTasks(animals, racks, events, now).filter((t) => t.dueAt <= endOfDay(now));
}

/** Count of tasks completed today: feed/refusal, weight and clean events logged today. */
export function doneToday(events: CareEvent[], now = Date.now()) {
  const s = startOfDay(now);
  const seen = new Set<string>();
  for (const e of events) {
    if (e.at < s) continue;
    if (e.type === 'feed' || e.type === 'refusal') seen.add(`feed-${e.animalId}`);
    else if (e.type === 'weight') seen.add(`weigh-${e.animalId}`);
    else if (e.type === 'clean' && e.rackId) seen.add(`clean-${e.rackId}`);
  }
  return seen.size;
}

/** How many tasks fall on each of the next `days` days (day 0 includes overdue). */
export function weekCounts(animals: Animal[], racks: Rack[], events: CareEvent[], now = Date.now(), days = 7) {
  const tasks = allTasks(animals, racks, events, now);
  const today = startOfDay(now);
  return Array.from({ length: days }, (_, i) => {
    const s = today + i * DAY;
    const e = s + DAY - 1;
    const n = tasks.filter((t) => (i === 0 ? t.dueAt <= e : t.dueAt >= s && t.dueAt <= e)).length;
    return { date: s, count: n };
  });
}

export function daysAgo(t: number | undefined, now = Date.now()) {
  if (t === undefined) return undefined;
  return Math.round((startOfDay(now) - startOfDay(t)) / DAY);
}

export function agoLabel(t: number | undefined, now = Date.now()) {
  const d = daysAgo(t, now);
  if (d === undefined) return 'Never';
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${d} days ago`;
}
