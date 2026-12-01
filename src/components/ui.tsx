import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import type { Animal } from '../db';
import { PersonIcon, RackIcon, ScaleIcon, SnakeIcon } from './Icons';

/** Round glass avatar: the animal's photo when it has one, a species icon otherwise. */
export function AnimalAvatar({ animal, size = 44 }: { animal?: Animal; size?: number }) {
  return (
    <span className="avatar glass tex" style={{ width: size, height: size }}>
      {animal?.photo ? (
        <img src={animal.photo} alt={`${animal.name}'s photo`} />
      ) : (
        <SnakeIcon size={Math.round(size * 0.55)} aria-label={animal ? animal.name : 'Animal'} />
      )}
    </span>
  );
}

export function TaskIcon({ kind, animal }: { kind: 'feed' | 'weigh' | 'clean'; animal?: Animal }) {
  if (kind === 'feed') return <AnimalAvatar animal={animal} />;
  return (
    <span className="avatar glass tex">
      {kind === 'weigh' ? <ScaleIcon size={24} /> : <RackIcon size={24} />}
    </span>
  );
}

export function ProfileAvatar({ photo, size = 48, name }: { photo?: string; size?: number; name?: string }) {
  return (
    <span className="ring iri" style={{ width: size, height: size, display: 'inline-block' }}>
      <span>{photo ? <img src={photo} alt={name ? `${name}'s profile photo` : 'Profile photo'} /> : <PersonIcon size={Math.round(size * 0.7)} />}</span>
    </span>
  );
}

export function ProgressRing({ done, total, size = 64 }: { done: number; total: number; size?: number }) {
  const r = 29;
  const c = 2 * Math.PI * r;
  const frac = total === 0 ? 1 : done / total;
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" role="img" aria-label={`${done} of ${total} done`}>
      <defs>
        <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF1C2" />
          <stop offset="0.35" stopColor="#E6A7FF" />
          <stop offset="0.65" stopColor="#9ED0FF" />
          <stop offset="1" stopColor="#A6FFE0" />
        </linearGradient>
        <pattern id="ringScale" width="14" height="12" patternUnits="userSpaceOnUse" patternTransform="scale(0.42)">
          <path d="M0 12 Q7 3 14 12 M-7 6 Q0 -3 7 6 M7 6 Q14 -3 21 6" fill="none" stroke="#1A1208" strokeOpacity="0.58" strokeWidth="1.1" />
        </pattern>
      </defs>
      <circle cx="36" cy="36" r={r} fill="#0C0B09" fillOpacity="0.4" />
      <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="8" />
      {frac > 0 && (
        <>
          <circle cx="36" cy="36" r={r} fill="none" stroke="url(#ringGrad)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 36 36)" />
          <circle cx="36" cy="36" r={r} fill="none" stroke="url(#ringScale)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 36 36)" />
        </>
      )}
    </svg>
  );
}

/* ---- toast with optional undo ---- */
interface ToastState { text: string; undo?: () => void }
const ToastCtx = createContext<(text: string, undo?: () => void) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((text: string, undo?: () => void) => {
    window.clearTimeout(timer.current);
    setToast({ text, undo });
    timer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>
          )}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

/** Resize a picked photo to a small JPEG data URL so it stores well offline. */
export function readPhoto(file: File, max = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function PhotoPicker({ value, onChange, label = 'Add photo', round = true }: { value?: string; onChange: (v: string) => void; label?: string; round?: boolean }) {
  return (
    <label className="glass tex" style={{ alignSelf: 'center', width: 112, height: 112, borderRadius: round ? '50%' : 24, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', overflow: 'hidden' }}>
      {value ? (
        <img src={value} alt="Selected photo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          <span style={{ fontSize: 12, fontWeight: 600 }}>{label}</span>
        </>
      )}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) onChange(await readPhoto(f));
        }}
      />
    </label>
  );
}
