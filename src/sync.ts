/**
 * Partner sync.
 *
 * Every local write lands in the outbox (see db.ts). When signed in to a collection, the outbox
 * is uploaded to Supabase, and changes from the partner are pulled down, live through Realtime
 * and on a timer as a backup. Offline, changes simply wait in the outbox.
 *
 * Conflicts: last saved wins, per record. A record with an unsent local change is never
 * overwritten by a pull; the local change is uploaded instead.
 */
import { useSyncExternalStore } from 'react';
import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { db, onLocalChange, type Animal, type CareEvent, type OutboxItem, type Profile, type Rack } from './db';
import { returnUrl, supabase } from './supabase';

/* ---------- state the screens read ---------- */

export interface Member { userId: string; name: string; role: string; photoPath?: string; isMe: boolean }

export interface SyncState {
  ready: boolean; // finished checking for a saved sign-in
  email?: string;
  userId?: string;
  collectionId?: string;
  collectionName?: string;
  members: Member[];
  status: 'off' | 'syncing' | 'synced' | 'offline' | 'error';
  pending: number;
  lastSynced?: number;
  error?: string;
}

let state: SyncState = { ready: false, members: [], status: 'off', pending: 0 };
const listeners = new Set<() => void>();
function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
export const getSyncState = () => state;
export function useSync(): SyncState {
  return useSyncExternalStore((fn) => (listeners.add(fn), () => listeners.delete(fn)), getSyncState);
}

/* ---------- meta (saved on this device) ---------- */

const getMeta = async <T,>(key: string) => (await db.meta.get(key))?.value as T | undefined;
const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });

/* ---------- pure helpers (tested) ---------- */

export type Kind = 'animal' | 'rack' | 'event';
export const KIND: Record<'animals' | 'racks' | 'events', Kind> = { animals: 'animal', racks: 'rack', events: 'event' };
export const TABLE: Record<Kind, 'animals' | 'racks' | 'events'> = { animal: 'animals', rack: 'racks', event: 'events' };

export interface RemoteRow { kind: Kind; id: string; data: Record<string, unknown>; deleted: boolean; updated_at?: string }

/** Small, fast fingerprint so a photo is only uploaded when it actually changed. */
export function hashString(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(36)}-${s.length.toString(36)}`;
}

/** What goes up to the server for a record: everything but the photo itself. */
export function toRemoteData(rec: Record<string, unknown>) {
  const { photo: _photo, photoHash: _hash, ...rest } = rec;
  void _photo; void _hash;
  return JSON.parse(JSON.stringify(rest)) as Record<string, unknown>;
}

/**
 * Writes pulled rows into this device. Rows with an unsent local change are skipped.
 * photos maps a photoPath to its downloaded data URL.
 */
export async function applyRemoteRows(rows: RemoteRow[], photos: Map<string, string>) {
  if (!rows.length) return 0;
  let applied = 0;
  await db.applyRemote(async () => {
    const waiting = new Set((await db.outbox.bulkGet(rows.map((r) => `${TABLE[r.kind]}:${r.id}`))).filter(Boolean).map((o) => o!.key));
    for (const r of rows) {
      const table = TABLE[r.kind];
      if (!table || waiting.has(`${table}:${r.id}`)) continue;
      applied++;
      if (r.deleted) {
        await db.table(table).delete(r.id);
        continue;
      }
      if (table === 'animals') {
        const data = { ...r.data, id: r.id } as unknown as Animal;
        const local = await db.animals.get(r.id);
        if (!data.photoPath) {
          delete data.photo;
        } else if (local?.photoPath === data.photoPath && local.photo) {
          data.photo = local.photo;
          data.photoHash = local.photoHash;
        } else if (photos.has(data.photoPath)) {
          data.photo = photos.get(data.photoPath);
          data.photoHash = hashString(data.photo!);
        } else {
          // Photo could not be downloaded right now: keep whatever we had and try again next pull.
          data.photo = local?.photo;
          data.photoHash = local?.photoHash;
          data.photoPath = local?.photoPath;
        }
        await db.animals.put(data);
      } else {
        await db.table(table).put({ ...r.data, id: r.id });
      }
    }
  });
  return applied;
}

/** Puts every animal, rack and log entry on this device into the outbox: the one-time upload. */
export async function queueEverything() {
  const at = Date.now();
  const items: OutboxItem[] = [];
  for (const table of ['animals', 'racks', 'events'] as const) {
    for (const id of (await db.table(table).toCollection().primaryKeys()) as string[]) items.push({ key: `${table}:${id}`, table, id, at });
  }
  items.push({ key: 'profile:me', table: 'profile', id: 'me', at });
  await db.outbox.bulkPut(items);
  return items.length - 1;
}

/* ---------- photos ---------- */

const BUCKET = 'photos';

async function uploadPhoto(cid: string, prefix: string, dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${cid}/${prefix}-${crypto.randomUUID().slice(0, 8)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

async function downloadPhoto(path: string): Promise<string | undefined> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) return undefined;
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => resolve(undefined);
    r.readAsDataURL(data);
  });
}

const removePhoto = (path?: string) => {
  if (path) supabase.storage.from(BUCKET).remove([path]).then(() => {}, () => {});
};

/* ---------- push ---------- */

async function push(cid: string) {
  const items = await db.outbox.toArray();
  if (!items.length) return;
  const rows: (RemoteRow & { collection_id: string })[] = [];
  const done: OutboxItem[] = [];

  for (const item of items) {
    if (item.table === 'profile') {
      await pushProfile(cid);
      done.push(item);
      continue;
    }
    let rec = (await db.table(item.table).get(item.id)) as Record<string, unknown> | undefined;
    if (rec && item.table === 'animals') rec = await ensureAnimalPhoto(cid, rec as unknown as Animal) as unknown as Record<string, unknown>;
    rows.push({ collection_id: cid, kind: KIND[item.table], id: item.id, data: rec ? toRemoteData(rec) : {}, deleted: !rec });
    done.push(item);
  }

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from('records').upsert(rows.slice(i, i + 500), { onConflict: 'collection_id,kind,id' });
    if (error) throw error;
  }

  // Clear what was sent, unless it changed again while uploading.
  await db.transaction('rw', db.outbox, async () => {
    const now = await db.outbox.bulkGet(done.map((d) => d.key));
    await db.outbox.bulkDelete(done.filter((d, i) => now[i]?.at === d.at).map((d) => d.key));
  });
}

async function ensureAnimalPhoto(cid: string, a: Animal): Promise<Animal> {
  if (!a.photo) {
    if (a.photoPath) {
      removePhoto(a.photoPath);
      await db.applyRemote(() => db.animals.update(a.id, { photoPath: undefined, photoHash: undefined }));
    }
    return { ...a, photoPath: undefined };
  }
  const hash = hashString(a.photo);
  if (a.photoPath && a.photoHash === hash) return a;
  const path = await uploadPhoto(cid, `animal-${a.id}`, a.photo);
  removePhoto(a.photoPath);
  await db.applyRemote(() => db.animals.update(a.id, { photoPath: path, photoHash: hash }));
  return { ...a, photoPath: path, photoHash: hash };
}

async function pushProfile(cid: string) {
  const p = await db.profile.get('me');
  if (!p || !state.userId) return;
  let photoPath = p.photoPath;
  if (!p.photo) photoPath = undefined;
  else if (!p.photoPath || p.photoHash !== hashString(p.photo)) {
    photoPath = await uploadPhoto(cid, `profile-${state.userId}`, p.photo);
    removePhoto(p.photoPath);
    const photoHash = hashString(p.photo);
    await db.applyRemote(() => db.profile.update('me', { photoPath, photoHash }));
  }
  const { error } = await supabase.from('members').update({ display_name: p.name, photo_path: photoPath ?? null }).eq('collection_id', cid).eq('user_id', state.userId);
  if (error) throw error;
}

/* ---------- pull ---------- */

const OVERLAP_MS = 30_000; // re-read the last 30 s each time, so a slow save is never missed

async function pull(cid: string) {
  const cursor = (await getMeta<string>(`cursor:${cid}`)) ?? '1970-01-01T00:00:00Z';
  let since = new Date(Math.max(0, Date.parse(cursor) - OVERLAP_MS)).toISOString();
  let newest = cursor;
  for (;;) {
    const { data, error } = await supabase
      .from('records')
      .select('kind,id,data,deleted,updated_at')
      .eq('collection_id', cid)
      .gt('updated_at', since)
      .order('updated_at', { ascending: true })
      .limit(1000);
    if (error) throw error;
    const rows = (data ?? []) as RemoteRow[];
    if (!rows.length) break;

    const local = await db.animals.bulkGet(rows.filter((r) => r.kind === 'animal').map((r) => r.id));
    const have = new Set(local.map((a) => a?.photoPath).filter(Boolean));
    const need = [...new Set(rows.map((r) => (r.kind === 'animal' && !r.deleted ? (r.data.photoPath as string | undefined) : undefined)).filter((p): p is string => !!p && !have.has(p)))];
    const photos = new Map<string, string>();
    for (let i = 0; i < need.length; i += 6) {
      await Promise.all(need.slice(i, i + 6).map(async (p) => { const d = await downloadPhoto(p); if (d) photos.set(p, d); }));
    }
    await applyRemoteRows(rows, photos);

    since = rows[rows.length - 1].updated_at!;
    if (since > newest) newest = since;
    if (rows.length < 1000) break;
  }
  await setMeta(`cursor:${cid}`, newest);
}

async function refreshMembers(cid: string) {
  const [{ data: col }, { data: mem }] = await Promise.all([
    supabase.from('collections').select('name').eq('id', cid).maybeSingle(),
    supabase.from('members').select('user_id,display_name,role,photo_path').eq('collection_id', cid)
  ]);
  const members: Member[] = (mem ?? []).map((m) => ({ userId: m.user_id, name: m.display_name, role: m.role, photoPath: m.photo_path ?? undefined, isMe: m.user_id === state.userId }));
  set({ collectionName: col?.name ?? state.collectionName, members });

  // A fresh device: fill in this person's name and photo from the collection.
  const me = members.find((m) => m.isMe);
  const p = await db.profile.get('me');
  if (me && p && (!p.name || (!p.photo && me.photoPath))) {
    const photo = !p.photo && me.photoPath ? await downloadPhoto(me.photoPath) : undefined;
    await db.applyRemote(() => db.profile.put({
      ...p,
      name: p.name || me.name,
      ...(photo ? { photo, photoPath: me.photoPath, photoHash: hashString(photo) } : {})
    }));
  }
}

/* ---------- the loop ---------- */

let channel: RealtimeChannel | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let running: Promise<void> | undefined;
let again = false;
let debounce: ReturnType<typeof setTimeout> | undefined;

async function countPending() {
  set({ pending: await db.outbox.where('key').noneOf(['profile:me']).count() });
}

/** Uploads waiting changes, then pulls new ones. Calls made while running are merged into one more pass. */
export function syncNow(): Promise<void> {
  const cid = state.collectionId;
  if (!cid || !state.userId) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        set({ status: 'offline' });
        break;
      }
      set({ status: 'syncing' });
      try {
        await push(cid);
        await pull(cid);
        set({ status: 'synced', lastSynced: Date.now(), error: undefined });
      } catch (e) {
        console.warn('[sync]', e);
        set({ status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error', error: (e as Error).message });
        break;
      }
    } while (again);
    await countPending();
  })().finally(() => { running = undefined; });
  return running;
}

function soon(ms = 600) {
  clearTimeout(debounce);
  debounce = setTimeout(() => void syncNow(), ms);
}

function connect(cid: string) {
  disconnect();
  set({ collectionId: cid });
  channel = supabase
    .channel(`collection-${cid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `collection_id=eq.${cid}` }, () => soon(300))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members', filter: `collection_id=eq.${cid}` }, () => void refreshMembers(cid))
    .subscribe((s) => { if (s === 'SUBSCRIBED') soon(0); });
  timer = setInterval(() => void syncNow(), 120_000);
  void refreshMembers(cid).catch(() => {});
  soon(0);
}

function disconnect() {
  if (channel) void supabase.removeChannel(channel);
  channel = undefined;
  clearInterval(timer);
}

async function onSession(session: Session | null) {
  if (!session) {
    disconnect();
    set({ ready: true, email: undefined, userId: undefined, collectionId: undefined, collectionName: undefined, members: [], status: 'off' });
    await countPending();
    return;
  }
  if (state.userId === session.user.id && state.collectionId) return;
  let cid = await getMeta<string>('collectionId');
  if (cid) {
    // Make sure this person still belongs to it.
    const { data, error } = await supabase.from('members').select('collection_id').eq('collection_id', cid).eq('user_id', session.user.id).maybeSingle();
    if (!error && !data) cid = undefined;
  }
  if (!cid) {
    // Signing in on a new device, or again after signing out: reconnect to their collection.
    const { data } = await supabase.from('members').select('collection_id').eq('user_id', session.user.id).order('joined_at').limit(1);
    if (data?.[0]) {
      cid = data[0].collection_id as string;
      await setMeta('collectionId', cid);
      await queueEverything();
    }
  }
  // Set who is signed in only after the collection is known, so screens never flash "no collection".
  set({ ready: true, email: session.user.email, userId: session.user.id });
  if (cid) connect(cid);
  else set({ status: 'off', collectionId: undefined });
}

let started = false;
/** Called once at app start. */
export function startSync() {
  if (started) return;
  started = true;
  capturePendingInvite();
  onLocalChange(() => { void countPending(); if (state.collectionId) soon(); });
  window.addEventListener('online', () => soon(0));
  window.addEventListener('offline', () => set({ status: state.collectionId ? 'offline' : 'off' }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(0); });
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
      cleanAuthParams();
      // Leave the auth callback before touching Supabase again.
      setTimeout(() => void onSession(session), 0);
    }
  });
  void countPending();
}

/* ---------- sign in ---------- */

export async function sendEmailLink(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: returnUrl(), shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyEmailCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ''), type: 'email' });
  if (error) throw error;
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl() } });
  if (error) throw error;
}

/** Signs out. Everything stays on this device; changes made while signed out upload on next sign-in. */
export async function signOut() {
  await syncNow().catch(() => {});
  await db.meta.delete('collectionId');
  await supabase.auth.signOut();
}

function cleanAuthParams() {
  const u = new URL(location.href);
  let changed = false;
  for (const k of ['code', 'error', 'error_code', 'error_description']) {
    if (u.searchParams.has(k)) { u.searchParams.delete(k); changed = true; }
  }
  if (changed) history.replaceState(null, '', u.toString());
}

/* ---------- collections and invites ---------- */

const INVITE_KEY = 'encompass.pendingInvite';

/** Pulls ?invite=CODE off the address and keeps it until the person has signed in. */
function capturePendingInvite() {
  const u = new URL(location.href);
  const code = u.searchParams.get('invite');
  if (!code) return;
  localStorage.setItem(INVITE_KEY, code);
  u.searchParams.delete('invite');
  history.replaceState(null, '', u.toString());
}
export const pendingInvite = () => localStorage.getItem(INVITE_KEY) ?? undefined;
export const clearPendingInvite = () => localStorage.removeItem(INVITE_KEY);

/** Accepts a whole invite link or just the code. */
export function parseInvite(text: string) {
  const t = text.trim();
  try {
    const code = new URL(t).searchParams.get('invite');
    if (code) return code.toUpperCase();
  } catch { /* not a link */ }
  return t.replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export async function localCounts() {
  const [animals, events, racks] = await Promise.all([db.animals.count(), db.events.count(), db.racks.count()]);
  return { animals, events, racks };
}

async function displayName() {
  return (await db.profile.get('me'))?.name ?? '';
}

/** Starts a new shared collection and uploads everything on this device into it. */
export async function createCollection(name: string) {
  const { data, error } = await supabase.rpc('create_collection', { p_name: name, p_display_name: await displayName() });
  if (error) throw error;
  const cid = data as string;
  await setMeta('collectionId', cid);
  await queueEverything();
  set({ collectionName: name });
  connect(cid);
  await syncNow();
}

/**
 * Joins a partner's collection. keepMine uploads this device's animals into it;
 * otherwise they are removed from this device first (after a backup is offered by the screen).
 */
export async function joinCollection(code: string, keepMine: boolean) {
  const { data, error } = await supabase.rpc('join_collection', { p_code: parseInvite(code), p_display_name: await displayName() });
  if (error) throw error;
  const cid = data as string;
  clearPendingInvite();
  if (keepMine) await queueEverything();
  else {
    await db.applyRemote(async () => {
      await Promise.all([db.animals.clear(), db.racks.clear(), db.events.clear(), db.outbox.clear()]);
      await db.outbox.put({ key: 'profile:me', table: 'profile', id: 'me', at: Date.now() });
    });
  }
  await setMeta('collectionId', cid);
  await db.meta.delete(`cursor:${cid}`);
  connect(cid);
  await syncNow();
}

export async function createInviteLink() {
  if (!state.collectionId) throw new Error('Set up sharing first');
  const { data, error } = await supabase.rpc('create_invite', { p_collection: state.collectionId });
  if (error) throw error;
  return `${returnUrl()}?invite=${data as string}`;
}

export async function renameCollection(name: string) {
  if (!state.collectionId) return;
  const { error } = await supabase.from('collections').update({ name }).eq('id', state.collectionId);
  if (error) throw error;
  set({ collectionName: name });
}

// Re-exported for screens that only need types.
export type { Animal, CareEvent, Profile, Rack };
