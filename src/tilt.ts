/**
 * Drives the iridescent shimmer. Sets CSS variables on <html>:
 *   --tx, --ty   tilt in the range -1..1
 *   --iri-angle  gradient angle (deg)
 *   --iri-pos    background-position for the shimmer layer
 *   --gloss-x/y  where the glass highlight sits (moves opposite the shimmer)
 * Sources, in priority order: phone gyro, pointer position, a slow idle drift.
 * Writing CSS variables (not React state) keeps this at zero re-renders.
 */
let lastInput = 0;
let raf = 0;
let started = false;

function apply(x: number, y: number) {
  const s = document.documentElement.style;
  s.setProperty('--tx', x.toFixed(3));
  s.setProperty('--ty', y.toFixed(3));
  s.setProperty('--iri-angle', `${Math.round(115 + x * 70 + y * 25)}deg`);
  s.setProperty('--iri-pos', `${Math.round(50 + x * 50)}% ${Math.round(50 + y * 50)}%`);
  s.setProperty('--gloss-x', `${Math.round(30 - x * 18)}%`);
  s.setProperty('--gloss-y', `${Math.round(10 - y * 10)}%`);
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

function onOrient(e: DeviceOrientationEvent) {
  if (e.gamma == null || e.beta == null) return;
  lastInput = Date.now();
  apply(clamp(e.gamma / 35), clamp((e.beta - 45) / 35));
}

function onPointer(e: PointerEvent) {
  if (e.pointerType === 'touch') return; // touch drags shouldn't fight the gyro
  lastInput = Date.now();
  apply(clamp((e.clientX / window.innerWidth) * 2 - 1), clamp((e.clientY / window.innerHeight) * 2 - 1));
}

export function startTilt() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  apply(0.2, -0.1);
  window.addEventListener('deviceorientation', onOrient);
  window.addEventListener('pointermove', onPointer, { passive: true });
  if (reduce) return;
  let last = 0;
  const loop = (t: number) => {
    if (Date.now() - lastInput > 1800 && t - last > 33) {
      last = t;
      apply(Math.sin(t / 1700) * 0.7, Math.cos(t / 2300) * 0.5);
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}

export function stopTilt() {
  cancelAnimationFrame(raf);
  window.removeEventListener('deviceorientation', onOrient);
  window.removeEventListener('pointermove', onPointer);
  started = false;
}

/** iOS needs a tap before it shares motion data. Returns true when allowed. */
export async function requestTiltPermission(): Promise<boolean> {
  const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  if (D && typeof D.requestPermission === 'function') {
    try {
      return (await D.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return 'DeviceOrientationEvent' in window;
}
