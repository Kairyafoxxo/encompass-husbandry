import { describe, expect, it } from 'vitest';
import { DAY, type Animal, type CareEvent, type Rack } from './db';
import { doneToday, dueToday, inShed, nextFeedDue, startOfDay, weekCounts } from './schedule';

const NOW = new Date('2026-12-01T20:00:00').getTime();
const T0 = startOfDay(NOW);

const animal = (over: Partial<Animal> = {}): Animal => ({
  id: 'a1',
  name: 'Goldie',
  species: 'Reticulated python',
  morph: 'Golden Child',
  sex: 'female',
  feedIntervalDays: 10,
  weighIntervalDays: 30,
  preyDefault: 'Medium rat',
  notes: '',
  createdAt: T0 - 60 * DAY,
  ...over
});
const ev = (type: CareEvent['type'], daysBack: number, over: Partial<CareEvent> = {}): CareEvent => ({
  id: `${type}-${daysBack}-${Math.random()}`,
  type,
  at: T0 - daysBack * DAY + 12 * 60 * 60 * 1000,
  animalId: 'a1',
  ...over
});

describe('nextFeedDue', () => {
  it('is last meal plus the interval', () => {
    expect(nextFeedDue(animal(), [ev('feed', 4)])).toBe(T0 + 6 * DAY);
  });
  it('is due right away for an animal never fed', () => {
    expect(nextFeedDue(animal(), [])).toBe(startOfDay(animal().createdAt));
  });
  it('retries after half the interval when the last meal was refused', () => {
    expect(nextFeedDue(animal(), [ev('feed', 20), ev('refusal', 3)])).toBe(T0 + 2 * DAY);
  });
  it('uses at least 2 days for a retry after a refusal', () => {
    const gecko = animal({ feedIntervalDays: 3 });
    expect(nextFeedDue(gecko, [ev('refusal', 0)])).toBe(T0 + 2 * DAY);
  });
  it('ignores an old refusal once the animal has eaten since', () => {
    expect(nextFeedDue(animal(), [ev('refusal', 8), ev('feed', 5)])).toBe(T0 + 5 * DAY);
  });
  it('pauses feeding while in shed and resumes after the shed', () => {
    const a = animal();
    expect(inShed(a, [ev('feed', 15), ev('opaque', 2)])).toBe(true);
    expect(nextFeedDue(a, [ev('feed', 15), ev('opaque', 2)])).toBeNull();
    expect(nextFeedDue(a, [ev('feed', 15), ev('opaque', 6), ev('shed', 1)])).toBe(T0 - 5 * DAY);
  });
});

describe('daily lists', () => {
  const rack: Rack = { id: 'r1', name: 'Rack A', tubs: 6, cleanIntervalDays: 7, createdAt: T0 - 30 * DAY };

  it('lists overdue and due-today tasks, not future ones', () => {
    const a = animal();
    const b = animal({ id: 'a2', name: 'Sol' });
    const events = [ev('feed', 10), ev('feed', 2, { animalId: 'a2' }), ev('weight', 5), ev('weight', 5, { animalId: 'a2' }), ev('clean', 9, { animalId: undefined, rackId: 'r1' })];
    const keys = dueToday([a, b], [rack], events, NOW).map((t) => t.key).sort();
    expect(keys).toEqual(['clean-r1', 'feed-a1']);
  });

  it('skips archived animals', () => {
    expect(dueToday([animal({ archived: true })], [], [], NOW)).toEqual([]);
  });

  it('counts each task done today once', () => {
    const events = [ev('feed', 0), ev('feed', 0), ev('weight', 0), ev('clean', 0, { animalId: undefined, rackId: 'r1' }), ev('feed', 1, { animalId: 'a2' })];
    expect(doneToday(events, NOW)).toBe(3);
  });

  it('buckets the week with overdue items on day one', () => {
    const counts = weekCounts([animal()], [], [ev('feed', 12), ev('weight', 27)], NOW);
    expect(counts.map((c) => c.count)).toEqual([1, 0, 0, 1, 0, 0, 0]);
  });
});
