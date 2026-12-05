import { useEffect, useState } from 'react';
import { exportBackup } from '../export';
import {
  createCollection, createInviteLink, joinCollection, localCounts, parseInvite, pendingInvite,
  sendEmailLink, signInWithGoogle, signOut, syncNow, useSync, verifyEmailCode
} from '../sync';
import { useToast } from './ui';

const errText = (e: unknown) => (e as Error)?.message || 'Something went wrong. Check your connection and try again.';

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Email link (with a typed code as backup) or Google. */
export function SignInPanel() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast(errText(e)); } finally { setBusy(false); }
  };

  if (sent)
    return (
      <div className="stack" style={{ gap: 12 }}>
        <p style={{ fontSize: 15, lineHeight: 1.5 }}>We emailed a sign-in link to <b>{email}</b>. Open it on this device.</p>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Using the installed app on a phone? The link opens your browser instead, so type the code from the email here.</p>
        <label className="field">Code from the email
          <input className="input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
        </label>
        <button className="btn primary block iri tex" disabled={busy || code.replace(/\D/g, '').length < 6} onClick={() => run(() => verifyEmailCode(email, code))}>
          {busy ? 'Checking…' : 'Sign in with code'}
        </button>
        <button className="btn text" onClick={() => { setSent(false); setCode(''); }}>Use a different email</button>
      </div>
    );

  return (
    <div className="stack" style={{ gap: 12 }}>
      <button className="btn ghost block" disabled={busy} onClick={() => run(signInWithGoogle)} style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center' }}>
        <GoogleMark /> Continue with Google
      </button>
      <div className="row faint" style={{ gap: 10, fontSize: 13, justifyContent: 'center' }}><span>or</span></div>
      <label className="field">Email
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      <button className="btn primary block iri tex" disabled={busy || !/.+@.+\..+/.test(email)} onClick={() => run(async () => { await sendEmailLink(email); setSent(true); })}>
        {busy ? 'Sending…' : 'Email me a sign-in link'}
      </button>
    </div>
  );
}

/** Start a new shared collection, or join a partner's with their invite link. */
export function CollectionPanel({ onDone }: { onDone?: (joined: boolean) => void }) {
  const toast = useToast();
  const invite = pendingInvite();
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>(invite ? 'join' : 'choose');
  const [name, setName] = useState('Our collection');
  const [code, setCode] = useState(invite ?? '');
  const [counts, setCounts] = useState({ animals: 0, events: 0, racks: 0 });
  const [keepMine, setKeepMine] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void localCounts().then(setCounts); }, []);
  const hasLocal = counts.animals + counts.events + counts.racks > 0;
  const summary = `${counts.animals} animal${counts.animals === 1 ? '' : 's'}, ${counts.racks} rack${counts.racks === 1 ? '' : 's'} and ${counts.events} log entr${counts.events === 1 ? 'y' : 'ies'}`;

  const run = async (fn: () => Promise<void>, joined: boolean) => {
    setBusy(true);
    try { await fn(); onDone?.(joined); } catch (e) { toast(errText(e)); } finally { setBusy(false); }
  };

  if (mode === 'create')
    return (
      <div className="stack" style={{ gap: 12 }}>
        <label className="field">Collection name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Golden Child Reptiles" />
        </label>
        {hasLocal && <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Your {summary} on this device will be uploaded into it. This happens once and keeps everything you already logged.</p>}
        <button className="btn primary block iri tex" disabled={busy || !name.trim()} onClick={() => run(() => createCollection(name.trim()), false)}>
          {busy ? 'Setting up…' : 'Create collection'}
        </button>
        <button className="btn text" onClick={() => setMode('choose')}>Back</button>
      </div>
    );

  if (mode === 'join')
    return (
      <div className="stack" style={{ gap: 12 }}>
        <label className="field">Invite link or code
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste the link your partner sent" />
        </label>
        {hasLocal && (
          <div className="card plain stack" style={{ gap: 8 }}>
            <p style={{ fontSize: 14, lineHeight: 1.5 }}>This device already has {summary}.</p>
            <div className="chips wrap">
              <button className={`chip ${keepMine ? 'on iri tex' : ''}`} onClick={() => setKeepMine(true)}>Add them to the shared collection</button>
              <button className={`chip ${!keepMine ? 'on iri tex' : ''}`} onClick={() => setKeepMine(false)}>Remove them from this device</button>
            </div>
            {!keepMine && <p className="muted" style={{ fontSize: 13 }}>A backup file downloads first, just in case.</p>}
          </div>
        )}
        <button className="btn primary block iri tex" disabled={busy || parseInvite(code).length < 6} onClick={() => run(async () => {
          if (hasLocal && !keepMine) await exportBackup();
          await joinCollection(code, keepMine);
        }, true)}>
          {busy ? 'Joining…' : 'Join collection'}
        </button>
        {!invite && <button className="btn text" onClick={() => setMode('choose')}>Back</button>}
      </div>
    );

  return (
    <div className="stack" style={{ gap: 12 }}>
      <button className="card plain" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setMode('create')}>
        <h3>Start a new collection</h3>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>You add the animals, then invite your partner with a link.</p>
      </button>
      <button className="card plain" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setMode('join')}>
        <h3>Join my partner's collection</h3>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Use the invite link they sent you.</p>
      </button>
    </div>
  );
}

function ago(t?: number) {
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function SyncStatusText() {
  const s = useSync();
  const waiting = s.pending ? `, ${s.pending} change${s.pending === 1 ? '' : 's'} waiting` : '';
  if (s.status === 'syncing') return <>Syncing…</>;
  if (s.status === 'offline') return <>Offline{waiting}. Saved on this device.</>;
  if (s.status === 'error') return <>Could not sync{waiting}. Will retry.</>;
  if (s.status === 'synced') return <>Synced {ago(s.lastSynced)}{waiting}</>;
  return <>Not syncing</>;
}

/** The Settings card: sign in, set up, invite, status. */
export function SyncCard() {
  const s = useSync();
  const toast = useToast();
  const [link, setLink] = useState<string>();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);

  if (!s.ready) return <section className="card stack" aria-label="Sync"><h3>Sync with your partner</h3><p className="muted">Checking…</p></section>;

  if (!s.userId)
    return (
      <section className="card stack" aria-label="Sync">
        <h3>Sync with your partner</h3>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Sign in to share one live collection with your partner. Everything still works offline and syncs when you're back online.</p>
        <SignInPanel />
      </section>
    );

  if (!s.collectionId)
    return (
      <section className="card stack" aria-label="Sync">
        <h3>Sync with your partner</h3>
        <p className="muted" style={{ fontSize: 14 }}>Signed in as {s.email}.</p>
        <CollectionPanel onDone={(joined) => toast(joined ? 'Joined. Your partner’s animals are on their way.' : 'Collection ready. Now invite your partner.')} />
        <button className="btn text" onClick={() => void signOut()}>Sign out</button>
      </section>
    );

  const partners = s.members.filter((m) => !m.isMe);
  return (
    <section className="card stack" aria-label="Sync">
      <h3>{s.collectionName ?? 'Shared collection'}</h3>
      <p className="muted" style={{ fontSize: 14 }} role="status"><SyncStatusText /></p>
      <p style={{ fontSize: 14, lineHeight: 1.5 }}>
        {partners.length ? <>Shared with {partners.map((m) => m.name || 'your partner').join(', ')}.</> : <>Only you so far. Invite your partner below.</>}
      </p>
      {link ? (
        <div className="stack" style={{ gap: 8 }}>
          <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" />
          <p className="faint" style={{ fontSize: 12 }}>Works once, for 7 days.</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost" style={{ flex: 1 }} onClick={async () => { await navigator.clipboard?.writeText(link); toast('Invite link copied'); }}>Copy</button>
            {'share' in navigator && <button className="btn primary iri tex" style={{ flex: 1 }} onClick={() => navigator.share({ title: 'Join my collection on Encompass Husbandry', url: link }).catch(() => {})}>Share</button>}
          </div>
        </div>
      ) : (
        <button className="btn primary block iri tex" onClick={async () => { try { setLink(await createInviteLink()); } catch (e) { toast(errText(e)); } }}>Invite your partner</button>
      )}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => void syncNow()}>Sync now</button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => void signOut()}>Sign out</button>
      </div>
      <p className="faint" style={{ fontSize: 12 }}>Signed in as {s.email}</p>
    </section>
  );
}
