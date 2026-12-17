import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

// This client deliberately uses the publishable key only. Never place a
// service-role/secret key in a Vite environment variable: VITE_* is public.
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storageKey: 'axolotl.auth',
      },
    })
  : null;

export function authRedirectUrl(hash = '#projects') {
  const target = new URL(window.location.origin);
  target.hash = hash;
  return target.toString();
}
