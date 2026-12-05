import Dexie, { type DBCore, type DBCoreMutateRequest, type DBCoreTable, type DBCoreTransaction, type EntityTable } from 'dexie';

export type Sex = 'female' | 'male' | 'unknown';

export interface Animal {
  id: string;
  name: string;
  species: string;
  morph: string;
  sex: Sex;
  hatchDate?: string; // YYYY-MM-DD
  photo?: string; // resized JPEG data URL
  photoPath?: string; // where the photo lives in shared storage once synced
  photoHash?: string; // fingerprint of the photo that photoPath holds
  rackId?: string;
  tub?: number;
  feedIntervalDays: number;
  weighIntervalDays: number;
  preyDefault: string;
  notes: string;
  createdAt: number;
  archived?: boolean;
}

export type EventType =
  | 'feed'
  | 'refusal'
  | 'weight'
  | 'opaque' // in shed: eyes blue, feeding paused
  | 'shed' // shed complete
  | 'clean'
  | 'health'
  | 'note';

export interface CareEvent {
  id: string;
  type: EventType;
  at: number; // epoch ms
  animalId?: string;
  rackId?: string;
  prey?: string;
  count?: number;
  grams?: number;
  note?: string;
  by?: string; // display name of who logged it
}

export interface Rack {
  id: string;
  name: string;
  tubs: number;
  cleanIntervalDays: number;
  createdAt: number;
}

export interface Profile {
  id: 'me';
  name: string;
  photo?: string;
  photoPath?: string;
  photoHash?: string;
  onboarded: boolean;
}

/** A local change waiting to be sent to the shared collection. One row per record. */
export interface OutboxItem {
  key: string; // `${table}:${id}`
  table: SyncedTable;
  id: string;
  at: number; // when it last changed; used so a change made mid-upload is not lost
}

export interface Meta {
  key: string;
  value: unknown;
}

export type SyncedTable = 'animals' | 'racks' | 'events' | 'profile';
export const SYNCED_TABLES: SyncedTable[] = ['animals', 'racks', 'events', 'profile'];

export class EncompassDB extends Dexie {
  animals!: EntityTable<Animal, 'id'>;
  events!: EntityTable<CareEvent, 'id'>;
  racks!: EntityTable<Rack, 'id'>;
  profile!: EntityTable<Profile, 'id'>;
  outbox!: EntityTable<OutboxItem, 'key'>;
  meta!: EntityTable<Meta, 'key'>;

  constructor(name = 'encompass-husbandry') {
    super(name);
    this.version(1).stores({
      animals: 'id, name, species, rackId, archived',
      events: 'id, type, at, animalId, rackId, [animalId+type]',
      racks: 'id, name',
      profile: 'id'
    });
    // v0.2: partner sync. outbox holds local changes not yet uploaded; meta holds sync state.
    this.version(2).stores({ outbox: 'key, at', meta: 'key' });
    this.use(outboxMiddleware);
  }

  /**
   * Run writes that came from the shared collection. They are not put in the outbox,
   * so they are never sent back up.
   */
  applyRemote<T>(fn: () => Promise<T>): Promise<T> {
    return this.transaction('rw', [this.animals, this.racks, this.events, this.profile, this.outbox, this.meta], (tx) => {
      remoteTx.add(tx.idbtrans as unknown as DBCoreTransaction);
      return fn();
    });
  }
}

/* ---- outbox: every local write to a synced table records what changed ---- */

const remoteTx = new WeakSet<DBCoreTransaction>();
const changeListeners = new Set<() => void>();
/** Called after any local change to synced data is saved. */
export function onLocalChange(fn: () => void) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

const isSynced = (name: string): name is SyncedTable => (SYNCED_TABLES as string[]).includes(name);

const outboxMiddleware = {
  stack: 'dbcore' as const,
  name: 'outbox',
  create(down: DBCore): DBCore {
    return {
      ...down,
      transaction(stores, mode, options) {
        // Widen every write that touches synced data so the outbox is written in the same transaction.
        const s = mode === 'readwrite' && stores.some(isSynced) && !stores.includes('outbox') ? [...stores, 'outbox'] : stores;
        return down.transaction(s, mode, options);
      },
      table(name) {
        const table = down.table(name);
        if (!isSynced(name)) return table;
        const wrapped: DBCoreTable = {
          ...table,
          async mutate(req: DBCoreMutateRequest) {
            if (remoteTx.has(req.trans)) return table.mutate(req);
            let ids: string[];
            if (req.type === 'add' || req.type === 'put') ids = req.values.map((v) => v?.id).filter(Boolean);
            else if (req.type === 'delete') ids = req.keys as string[];
            else {
              const found = await table.query({ trans: req.trans, values: false, query: { index: table.schema.primaryKey, range: req.range } });
              ids = found.result as string[];
            }
            const res = await table.mutate(req);
            if (ids.length) {
              const at = Date.now();
              await down.table('outbox').mutate({
                type: 'put',
                trans: req.trans,
                values: ids.map((id) => ({ key: `${name}:${id}`, table: name, id, at }))
              });
              const t = req.trans as unknown as Partial<IDBTransaction>;
              const fire = () => changeListeners.forEach((fn) => fn());
              if (typeof t.addEventListener === 'function') t.addEventListener('complete', fire);
              else setTimeout(fire, 0);
            }
            return res;
          }
        };
        return wrapped;
      }
    };
  }
};

export const db = new EncompassDB();

export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export const DAY = 24 * 60 * 60 * 1000;

export const SPECIES = [
  'Reticulated python',
  'Ball python',
  'Corn snake',
  'Boa constrictor',
  'Carpet python',
  'Hognose',
  'Leopard gecko',
  'Crested gecko',
  'Bearded dragon',
  'Blue tongue skink',
  'Tortoise',
  'Other'
];

/** Suggested care defaults per species; every value stays editable. */
export const SPECIES_PRESETS: Record<string, { feed: number; prey: string }> = {
  'Reticulated python': { feed: 10, prey: 'Medium rat' },
  'Ball python': { feed: 10, prey: 'Small rat' },
  'Corn snake': { feed: 7, prey: 'Adult mouse' },
  'Boa constrictor': { feed: 14, prey: 'Medium rat' },
  'Carpet python': { feed: 10, prey: 'Small rat' },
  Hognose: { feed: 7, prey: 'Mouse fuzzy' },
  'Leopard gecko': { feed: 3, prey: 'Dubia roaches' },
  'Crested gecko': { feed: 2, prey: 'Fruit diet' },
  'Bearded dragon': { feed: 1, prey: 'Greens + insects' },
  'Blue tongue skink': { feed: 4, prey: 'Mixed diet' },
  Tortoise: { feed: 1, prey: 'Greens' },
  Other: { feed: 7, prey: '' }
};

export async function getProfile(): Promise<Profile> {
  return (await db.profile.get('me')) ?? { id: 'me', name: '', onboarded: false };
}

export async function logEvent(e: Omit<CareEvent, 'id' | 'at' | 'by'> & { at?: number }) {
  const p = await getProfile();
  const ev: CareEvent = { id: newId(), at: Date.now(), by: p.name || undefined, ...e };
  await db.events.add(ev);
  return ev;
}
