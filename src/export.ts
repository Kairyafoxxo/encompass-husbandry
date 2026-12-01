import { db, type Animal, type CareEvent, type Profile, type Rack } from './db';

const esc = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[], cols: string[]) {
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 10);

export async function exportCsv() {
  const [animals, events, racks] = await Promise.all([db.animals.toArray(), db.events.toArray(), db.racks.toArray()]);
  const rack = (id?: string) => racks.find((r) => r.id === id)?.name ?? '';
  const name = (id?: string) => animals.find((a) => a.id === id)?.name ?? '';
  download(
    `encompass-animals-${stamp()}.csv`,
    toCsv(animals.map((a) => ({ ...a, rack: rack(a.rackId), photo: a.photo ? 'yes' : '' })), ['name', 'species', 'morph', 'sex', 'hatchDate', 'rack', 'tub', 'feedIntervalDays', 'preyDefault', 'archived', 'notes', 'photo']),
    'text/csv'
  );
  download(
    `encompass-log-${stamp()}.csv`,
    toCsv(
      events.sort((a, b) => a.at - b.at).map((e) => ({ ...e, date: new Date(e.at).toISOString(), animal: name(e.animalId), rack: rack(e.rackId) })),
      ['date', 'type', 'animal', 'rack', 'prey', 'count', 'grams', 'note', 'by']
    ),
    'text/csv'
  );
}

interface Backup { app: 'encompass-husbandry'; version: 1; animals: Animal[]; events: CareEvent[]; racks: Rack[]; profile?: Profile }

export async function exportBackup() {
  const backup: Backup = {
    app: 'encompass-husbandry',
    version: 1,
    animals: await db.animals.toArray(),
    events: await db.events.toArray(),
    racks: await db.racks.toArray(),
    profile: await db.profile.get('me')
  };
  download(`encompass-backup-${stamp()}.json`, JSON.stringify(backup), 'application/json');
}

/** Merges a backup into this device. Existing records with the same id are replaced. */
export async function importBackup(file: File) {
  const data = JSON.parse(await file.text()) as Backup;
  if (data.app !== 'encompass-husbandry') throw new Error('This file is not an Encompass Husbandry backup.');
  await db.transaction('rw', db.animals, db.events, db.racks, async () => {
    await db.animals.bulkPut(data.animals ?? []);
    await db.events.bulkPut(data.events ?? []);
    await db.racks.bulkPut(data.racks ?? []);
  });
  return { animals: data.animals?.length ?? 0, events: data.events?.length ?? 0, racks: data.racks?.length ?? 0 };
}
