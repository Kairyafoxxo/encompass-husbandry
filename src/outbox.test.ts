import { beforeEach, describe, expect, it } from 'vitest';
import { EncompassDB } from './db';

let db: EncompassDB;
let n = 0;
beforeEach(async () => {
  db = new EncompassDB(`outbox-test-${n++}`);
  await db.open();
});

const animal = (id: string, name = 'Goldie') => ({
  id, name, species: 'Reticulated python', morph: '', sex: 'unknown' as const,
  feedIntervalDays: 10, weighIntervalDays: 30, preyDefault: '', notes: '', createdAt: 1
});

describe('outbox', () => {
  it('records adds, updates and deletes made on this device', async () => {
    await db.animals.add(animal('a1'));
    await db.events.bulkPut([{ id: 'e1', type: 'feed', at: 1 }, { id: 'e2', type: 'feed', at: 2 }]);
    expect((await db.outbox.toArray()).map((o) => o.key).sort()).toEqual(['animals:a1', 'events:e1', 'events:e2']);
    await db.outbox.clear();
    await db.animals.update('a1', { name: 'Goldie II' });
    await db.events.delete('e1');
    expect((await db.outbox.toArray()).map((o) => o.key).sort()).toEqual(['animals:a1', 'events:e1']);
  });

  it('records the ids removed by a clear', async () => {
    await db.racks.bulkAdd([{ id: 'r1', name: 'A', tubs: 4, cleanIntervalDays: 7, createdAt: 1 }, { id: 'r2', name: 'B', tubs: 4, cleanIntervalDays: 7, createdAt: 1 }]);
    await db.outbox.clear();
    await db.racks.clear();
    expect((await db.outbox.toArray()).map((o) => o.key).sort()).toEqual(['racks:r1', 'racks:r2']);
  });

  it('does not record changes that came from the shared collection', async () => {
    await db.applyRemote(async () => {
      await db.animals.put(animal('a2'));
      await db.events.delete('nope');
    });
    expect(await db.animals.get('a2')).toBeTruthy();
    expect(await db.outbox.count()).toBe(0);
    // and a normal write afterwards is recorded again
    await db.animals.update('a2', { name: 'Other' });
    expect(await db.outbox.count()).toBe(1);
  });

  it('does not track the outbox or meta tables themselves', async () => {
    await db.meta.put({ key: 'cursor', value: 'x' });
    expect(await db.outbox.count()).toBe(0);
  });
});
