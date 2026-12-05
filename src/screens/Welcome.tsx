import { useEffect, useState } from 'react';
import { db, newId, SPECIES, SPECIES_PRESETS, type Profile } from '../db';
import { CheckIcon } from '../components/Icons';
import { PhotoPicker } from '../components/ui';
import { CollectionPanel, SignInPanel } from '../components/SyncSetup';
import { pendingInvite, useSync } from '../sync';
import { requestTiltPermission } from '../tilt';

const STEP_KEY = 'encompass.welcomeStep';

const SLIDES = [
  { title: 'Log things in just one tap', body: 'Feedings, weights, sheds and cleanings. Tap the egg, pick what happened, done.', icon: 'tap' },
  { title: 'Know what is due tonight', body: 'Each animal keeps its own schedule. Refusals and sheds shift the next feeding for you.', icon: 'moon' },
  { title: 'Shared with your partner', body: 'You both see the same animals, with who logged what, even offline.', icon: 'people' }
];

function SlideIcon({ kind }: { kind: string }) {
  const p = { width: 72, height: 72, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (kind === 'tap') return <svg {...p}><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10" /><path d="M12 10V8.5a1.5 1.5 0 0 1 3 0V11" /><path d="M15 11v-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.8-2.4L4.4 15.6a1.6 1.6 0 0 1 2.4-2.1L9 15" /></svg>;
  if (kind === 'moon') return <svg {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /><path d="M15 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" /></svg>;
  return <svg {...p}><circle cx="8.5" cy="8" r="3.2" /><circle cx="16.5" cy="9" r="2.6" /><path d="M2.5 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><path d="M14.5 14.8c.6-.2 1.3-.3 2-.3 2.8 0 5 1.8 5 4.5" /></svg>;
}

export function Welcome({ profile }: { profile: Profile }) {
  // The step survives a reload, because signing in with Google or an email link reloads the page.
  const [step, setStepRaw] = useState(() => Number(localStorage.getItem(STEP_KEY)) || (pendingInvite() ? 4 : 0));
  const setStep = (fn: number | ((s: number) => number)) =>
    setStepRaw((s) => { const n = typeof fn === 'function' ? fn(s) : fn; localStorage.setItem(STEP_KEY, String(n)); return n; });
  const sync = useSync();
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState(profile.name);
  const [photo, setPhoto] = useState(profile.photo);
  const [notif, setNotif] = useState(false);
  const [tilt, setTilt] = useState(false);
  const [aName, setAName] = useState('');
  const [aPhoto, setAPhoto] = useState<string>();
  const [species, setSpecies] = useState('Reticulated python');
  const next = () => setStep((s) => s + 1);

  // Once signed in, move on: to the collection choice, or past it if this account already has one.
  useEffect(() => {
    if (step === 5 && sync.userId) setStep(sync.collectionId ? 7 : 6);
  }, [step, sync.userId, sync.collectionId]);

  async function finish(withAnimal: boolean) {
    if (withAnimal && aName.trim()) {
      const p = SPECIES_PRESETS[species];
      await db.animals.add({
        id: newId(), name: aName.trim(), species, morph: '', sex: 'unknown', photo: aPhoto,
        feedIntervalDays: p?.feed ?? 7, weighIntervalDays: 30, preyDefault: p?.prey ?? '', notes: '', createdAt: Date.now()
      });
    }
    setStep(9);
  }

  const screen = (children: React.ReactNode, center = false) => (
    <main className="screen" style={{ maxWidth: 560, margin: '0 auto', width: '100%', paddingBottom: 36, justifyContent: center ? 'center' : undefined, minHeight: '100dvh' }}>{children}</main>
  );

  if (step === 0)
    return screen(
      <div className="stack" style={{ alignItems: 'center', flex: 1, gap: 10 }}>
        {/* Hero logo placeholder: square, 340 on phones, 480 on desktop. Swap for the real logo file. */}
        <div className="logo-ph" role="img" aria-label="Logo placeholder" style={{ width: 'min(340px, 86vw)', aspectRatio: '1', maxWidth: 480 }}>
          <span className="display" style={{ fontSize: 26, fontWeight: 800, letterSpacing: '0.06em' }}>HERO LOGO</span>
          <span className="muted" style={{ fontSize: 14, fontWeight: 600 }}>Phone 340 × 340 · Desktop 480 × 480</span>
        </div>
        <h1 style={{ textAlign: 'center', lineHeight: 1.05, marginTop: 16 }}>Encompass<br /><span className="iri-text">Husbandry</span></h1>
        <p className="muted" style={{ textAlign: 'center', fontSize: 16, maxWidth: 280 }}>Every feeding, shed and clutch, in one place.</p>
        <div style={{ flex: 1 }} />
        <button className="btn primary block iri tex" onClick={next}>Get started</button>
        <button className="btn text" onClick={() => setStep(4)}>Skip the intro</button>
      </div>
    );

  if (step >= 1 && step <= 3) {
    const s = SLIDES[step - 1];
    return screen(
      <div className="stack" style={{ flex: 1, gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="btn text" onClick={() => setStep(4)}>Skip</button></div>
        <div className="stack" style={{ flex: 1, justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 28 }}>
          <div className="glass tex" style={{ width: 148, height: 148, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SlideIcon kind={s.icon} /></div>
          <div>
            <h2 style={{ fontSize: 30 }}>{s.title}</h2>
            <p className="muted" style={{ fontSize: 16, lineHeight: 1.5, marginTop: 10, maxWidth: 300 }}>{s.body}</p>
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'center', gap: 8 }} aria-hidden="true">
          {[1, 2, 3].map((n) => <span key={n} className={n === step ? 'iri' : ''} style={{ height: 8, width: n === step ? 26 : 8, borderRadius: 4, background: n === step ? undefined : '#4a4236' }} />)}
        </div>
        <button className="btn primary block iri tex" onClick={next}>{step === 3 ? 'Continue' : 'Next'}</button>
      </div>
    );
  }

  if (step === 4)
    return screen(
      <div className="stack" style={{ flex: 1, gap: 14 }}>
        <h2 style={{ fontSize: 32, marginTop: 40 }}>About you</h2>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.5 }}>Your name shows on everything you log, so you and your partner can see who did what.</p>
        <PhotoPicker value={photo} onChange={setPhoto} label="Profile photo" />
        <label className="field">Your name<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kai" autoFocus /></label>
        <div style={{ flex: 1 }} />
        <button className="btn primary block iri tex" onClick={async () => { await db.profile.put({ id: 'me', name: name.trim(), photo, onboarded: false }); next(); }}>Continue</button>
      </div>
    );

  if (step === 5)
    return screen(
      <div className="stack" style={{ flex: 1, gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="btn text" onClick={() => setStep(7)}>Use offline for now</button></div>
        <h2 style={{ fontSize: 32 }}>Sign in</h2>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.5 }}>So you and your partner share one live collection. You can also do this later in Settings.</p>
        {sync.ready ? <SignInPanel /> : <p className="muted">Checking…</p>}
      </div>
    );

  if (step === 6)
    return screen(
      <div className="stack" style={{ flex: 1, gap: 14 }}>
        <h2 style={{ fontSize: 32, marginTop: 40 }}>{pendingInvite() ? 'Join your partner' : 'Your collection'}</h2>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.5 }}>One collection holds every animal, rack and log entry, shared by everyone in it.</p>
        <CollectionPanel onDone={(j) => { setJoined(j); setStep(7); }} />
      </div>
    );

  if (step === 7)
    return screen(
      <div className="stack" style={{ flex: 1, gap: 14 }}>
        <h2 style={{ fontSize: 32, marginTop: 40 }}>Two quick things</h2>
        <p className="muted" style={{ fontSize: 16 }}>Both are optional, and you can change them later in Settings.</p>
        <div className="card plain row">
          <div style={{ flex: 1 }}><h3>Feeding reminders</h3><p className="muted" style={{ fontSize: 14, marginTop: 4 }}>One gentle notification each evening with what is due.</p></div>
          <button className={`btn small ${notif ? 'iri tex' : 'ghost'}`} onClick={async () => { if ('Notification' in window) setNotif((await Notification.requestPermission()) === 'granted'); }}>{notif ? 'On' : 'Allow'}</button>
        </div>
        <div className="card plain row">
          <div style={{ flex: 1 }}><h3>Tilt shimmer</h3><p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Lets the shimmer follow your phone as you move it.</p></div>
          <button className={`btn small ${tilt ? 'iri tex' : 'ghost'}`} onClick={async () => setTilt(await requestTiltPermission())}>{tilt ? 'On' : 'Allow'}</button>
        </div>
        <div style={{ flex: 1 }} />
        <button className="btn primary block iri tex" onClick={() => setStep(joined ? 9 : 8)}>Continue</button>
      </div>
    );

  if (step === 8)
    return screen(
      <div className="stack" style={{ flex: 1, gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="btn text" onClick={() => finish(false)}>Skip for now</button></div>
        <h2 style={{ fontSize: 32 }}>Add your first animal</h2>
        <PhotoPicker value={aPhoto} onChange={setAPhoto} />
        <label className="field">Name<input className="input" value={aName} onChange={(e) => setAName(e.target.value)} placeholder="e.g. Goldie" /></label>
        <div className="field">Species
          <div className="chips wrap">{SPECIES.slice(0, 8).concat('Other').map((s) => <button key={s} className={`chip ${s === species ? 'on iri tex' : ''}`} onClick={() => setSpecies(s)}>{s}</button>)}</div>
        </div>
        <div style={{ flex: 1 }} />
        <button className="btn primary block iri tex" onClick={() => finish(true)} disabled={!aName.trim()} style={{ opacity: aName.trim() ? 1 : 0.5 }}>Save and finish</button>
      </div>
    );

  return screen(
    <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 18 }}>
      <div className="glass tex" style={{ width: 148, height: 148, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><CheckIcon size={64} /></div>
      <h2 style={{ fontSize: 32 }}>You're all set</h2>
      <p className="muted" style={{ fontSize: 16, maxWidth: 290 }}>
        {sync.collectionId ? 'Your collection is ready and shared. Everything also saves on this device and works offline.' : 'Your collection is ready. Everything saves on this device and works offline.'}
      </p>
      <button className="btn primary block iri tex" onClick={async () => { const p = await db.profile.get('me'); await db.profile.put({ ...p, id: 'me', name: name.trim(), photo, onboarded: true }); localStorage.removeItem(STEP_KEY); }}>Go to Today</button>
    </div>,
    true
  );
}
