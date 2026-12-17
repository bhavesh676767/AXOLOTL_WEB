import { authRedirectUrl, isSupabaseConfigured, supabase } from './supabase';

const unavailableMessage = 'Authentication is not configured yet. Add the public Supabase settings and try again.';
const genericSignInMessage = 'We could not sign you in. Check your details and try again.';

export const passwordRequirements = [
  'At least 12 characters',
  'One uppercase letter',
  'One lowercase letter',
  'One number',
];

export function normaliseEmail(email) {
  return email.trim().toLowerCase();
}

export function validatePassword(password) {
  if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Use a stronger password: 12+ characters with uppercase, lowercase, and a number.';
  }

  return null;
}

function configured() {
  return isSupabaseConfigured && supabase;
}

export async function signInWithPassword({ email, password }) {
  if (!configured()) return { error: unavailableMessage };

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normaliseEmail(email),
    password,
  });

  return error ? { error: genericSignInMessage } : { data };
}

export async function registerWithPassword({ name, email, track, password }) {
  if (!configured()) return { error: unavailableMessage };

  const { data, error } = await supabase.auth.signUp({
    email: normaliseEmail(email),
    password,
    options: {
      emailRedirectTo: authRedirectUrl(),
      // User metadata is only profile data. It must never be used for roles,
      // authorization, or Row Level Security decisions.
      data: {
        full_name: name.trim().slice(0, 80),
        track,
      },
    },
  });

  if (error) return { error: 'We could not create that account. Please try again.' };

  return { data, confirmationRequired: !data.session };
}

export async function sendPasswordRecovery(email) {
  if (!configured()) return { error: unavailableMessage };

  const { error } = await supabase.auth.resetPasswordForEmail(normaliseEmail(email), {
    redirectTo: authRedirectUrl('#reset-password'),
  });

  // Keep this response deliberately non-enumerating.
  return error ? { error: 'We could not send the recovery email. Please try again.' } : { sent: true };
}

export async function updatePassword(password) {
  if (!configured()) return { error: unavailableMessage };

  const { error } = await supabase.auth.updateUser({ password });
  return error ? { error: 'We could not update your password. Request a new recovery link and try again.' } : { updated: true };
}

export async function beginOAuth(provider) {
  if (!configured()) return { error: unavailableMessage };
  if (provider !== 'google') return { error: 'That sign-in option is not available.' };

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: authRedirectUrl() },
  });
  return error ? { error: 'Google sign-in is unavailable right now. Please try again.' } : { started: true };
}

export async function signOut() {
  if (!configured()) return { error: unavailableMessage };
  const { error } = await supabase.auth.signOut();
  return error ? { error: 'We could not sign you out. Please try again.' } : { signedOut: true };
}
