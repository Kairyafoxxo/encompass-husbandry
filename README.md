# Encompass Husbandry

A reptile care tracker for phone and web: feedings, weigh-ins, sheds, cleanings and racks, in the
"Golden Child" theme (black-to-brown scales with a tilt-reactive iridescent shimmer).

It is an installable web app (PWA): open it in Safari or Chrome and choose **Add to Home Screen**.
It works offline and updates itself whenever a new version is published.

## What's new in version 0.2: partner sync

- Sign in with an email link (or the code in that email), or with Google
- Start a shared collection, or join your partner's with a one-time invite link
- Live sync through Supabase (free plan): changes show up on the other phone within seconds
- Works offline: changes wait on the device and upload when it's back online
- Animal and profile photos are stored in a private Supabase bucket only your collection can see
- Everything already on the device uploads once when you start a collection

One-time Supabase setup: [supabase/SETUP.md](supabase/SETUP.md). The tables and security rules are in
[supabase/schema.sql](supabase/schema.sql).

## What's in version 0.1

- First-launch welcome flow (logo placeholder, intro slides, profile, permissions, first animal)
- **Today**: what's due (feedings, weigh-ins, rack cleanings), one-tap check-off with undo, progress bubble, week strip
- **Animals**: photo grid or table, search, species filter, status pills (due, in shed, refused)
- **Animal page**: stats, weight chart with feedings marked, full history (with who logged it)
- **Log sheet** (the egg button): fed, refused, weight, in shed, shed done, cleaned, health, note
- Smart schedule: per-animal interval; a refusal retries at half the interval (at least 2 days); feeding pauses while in shed
- **Racks**: tub map, cleaning reminders, printable QR labels that open the animal when scanned
- **Settings**: profile photo and name, CSV export, full backup and restore, tilt permission

Data is stored on the device (IndexedDB) and, once signed in, synced to the shared collection.

## Logo

The hero logo is a placeholder. Supply a square image with a transparent background:
SVG, or PNG at 1440 × 1440. It displays at 340 × 340 on phones and 480 × 480 on desktop.
App icons live in `public/` (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`).

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # schedule logic tests
npm run build    # production build into dist/
```

## Hosting (free)

The build uses relative paths, so `dist/` works on any static host.

- **GitHub Pages** (the live host): every push to `main` builds, tests and publishes automatically.
  Live at https://kairyafoxxo.github.io/encompass-husbandry/. Needs a public repo on GitHub's free
  plan and Settings > Pages > Source set to "GitHub Actions".
- **Cloudflare Pages or Netlify**: work with a private repo. Connect the repo, build command
  `npm run build`, output folder `dist`.
