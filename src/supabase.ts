import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to ship in the app: what it can reach is limited by the
// row level security rules in supabase/schema.sql. Both values can be overridden at build time.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://kajttryekbovpkezcpzi.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_a2YUuVVAWV9kZqk1uQbtYw_TlcPsHaO';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    // PKCE puts the sign-in result in ?code=..., which leaves the #/route hash alone.
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true
  }
});

/** Where sign-in emails and Google send people back to: this exact page, without the route. */
export const returnUrl = () => `${location.origin}${location.pathname}`;
