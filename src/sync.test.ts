import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { applyRemoteRows, hashString, parseInvite, queueEverything, toRemoteData } from './sync';

const animal = (id: string, extra: Record<string, unknown> = {}) => ({
  id, name: 'Goldie', species: 'Reticulated python', morph: '', sex: 'unknown' as const,
  feedIntervalDays: 10, weighIntervalDays: 30, preyDefault: '', notes: '', createdAt: 1, ...extra
});

beforeEach(async () => {
  await Promise.all([db.animals.clear(), db.events.clear(), db.racks.clear()]);
  await db.outbox.clear();
});

describe('sync helpers', () => {
  it('never uploads the photo itself', () => {
    expect(toRemoteData({ id: 'a', photo: 'data:image/jpeg;base64,xx', photoHash: 'h', photoPath: 'c/p.jpg', tub: undefined })).toEqual({ id: 'a', photoPath: 'c/p.jpg' });
  });

  it('reads an invite code from a link or typed text', () => {
    expect(parseInvite('https://kairyafoxxo.github.io/encompass-husbandry/?invite=ab12cd34ef')).toBe('AB12CD34EF');
    expect(parseInvite(' ab12-cd34 ef ')).toBe('AB12CD34EF');
  });

  it('fingerprints change when the photo changes', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });

  it('queues every local record once for the first upload', async () => {
    await db.animals.add(animal('a1'));
    await db.events.add({ id: 'e1', type: 'feed', at: 1 });
    await db.outbox.clear();
    expect(await queueEverything()).toBe(2);
    expect((await db.outbox.toArray()).map((o) => o.key).sort()).toEqual(['animals:a1', 'events:e1', 'profile:me']);
  });
});

describe('applying the partner’s changes', () => {
  it('adds, updates and deletes without queueing them back up', async () => {
    await db.applyRemote(() => db.events.put({ id: 'gone', type: 'note', at: 1 }));
    const n = await applyRemoteRows([
      { kind: 'animal', id: 'a1', data: animal('a1') as never, deleted: false },
      { kind: 'event', id: 'e1', data: { type: 'feed', at: 5, by: 'Partner' }, deleted: false },
      { kind: 'event', id: 'gone', data: {}, deleted: true }
    ], new Map());
    expect(n).toBe(3);
    expect((await db.animals.get('a1'))?.name).toBe('Goldie');
    expect((await db.events.get('e1'))?.by).toBe('Partner');
    expect(await db.events.get('gone')).toBeUndefined();
    expect(await db.outbox.count()).toBe(0);
  });

  it('keeps an unsent local edit instead of the incoming one', async () => {
    await db.animals.add(animal('a1', { name: 'Mine' }));
    await applyRemoteRows([{ kind: 'animal', id: 'a1', data: animal('a1', { name: 'Theirs' }) as never, deleted: false }], new Map());
    expect((await db.animals.get('a1'))?.name).toBe('Mine');
  });

  it('uses downloaded photos, and keeps the current one when the path is unchanged', async () => {
    await applyRemoteRows([{ kind: 'animal', id: 'a1', data: animal('a1', { photoPath: 'c/1.jpg' }) as never, deleted: false }], new Map([['c/1.jpg', 'data:one']]));
    let a = await db.animals.get('a1');
    expect(a?.photo).toBe('data:one');
    expect(a?.photoHash).toBe(hashString('data:one'));
    await applyRemoteRows([{ kind: 'animal', id: 'a1', data: animal('a1', { name: 'Renamed', photoPath: 'c/1.jpg' }) as never, deleted: false }], new Map());
    a = await db.animals.get('a1');
    expect(a?.photo).toBe('data:one');
    expect(a?.name).toBe('Renamed');
    await applyRemoteRows([{ kind: 'animal', id: 'a1', data: animal('a1') as never, deleted: false }], new Map());
    expect((await db.animals.get('a1'))?.photo).toBeUndefined();
  });
});
