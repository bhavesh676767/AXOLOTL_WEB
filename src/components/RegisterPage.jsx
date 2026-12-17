import { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import AuthLayout from './AuthLayout';
import AuthSocialOptions from './AuthSocialOptions';
import { passwordRequirements, registerWithPassword, validatePassword } from '../lib/auth';

const inputClass = 'mt-2.5 w-full rounded-xl border border-[#dce1df] bg-[#f7f8f6] px-5 py-4 text-base font-semibold text-[#171a1d] outline-none transition placeholder:font-medium placeholder:text-[#77807e] focus:border-[#0b807b] focus:bg-white focus:ring-4 focus:ring-[#0b807b]/10';

function Field({ label, children }) {
  return <label className="block text-xs font-semibold tracking-[.02em] text-[#171a1d]">{label}{children}</label>;
}

export default function RegisterPage({ onBack, onAuthenticated }) {
  const [form, setForm] = useState({ name: '', email: '', track: '', password: '', confirmPassword: '', terms: false });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ kind: '', message: '' });

  const update = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setStatus({ kind: '', message: '' });
    const passwordError = validatePassword(form.password);
    if (passwordError) return setStatus({ kind: 'error', message: passwordError });
    if (form.password !== form.confirmPassword) return setStatus({ kind: 'error', message: 'Your passwords do not match.' });

    setBusy(true);
    const result = await registerWithPassword(form);
    setBusy(false);
    if (result.error) return setStatus({ kind: 'error', message: result.error });
    if (result.confirmationRequired) return setStatus({ kind: 'success', message: 'Check your inbox to confirm your email, then we will bring you into the jam.' });

    setStatus({ kind: 'success', message: 'Your account is ready. Taking you to your projects…' });
    window.setTimeout(onAuthenticated, 500);
  };

  const isSuccess = status.kind === 'success';

  return (
    <AuthLayout register onBack={onBack}>
      <div className="mx-auto my-auto w-full max-w-[25rem]">
        <h1 className="font-malevice text-[clamp(3rem,4.3vw,4.4rem)] font-black leading-[.78] tracking-tight">JOIN THE<br />JAM.</h1>
        <p className="mt-5 text-sm leading-6 text-[#171a1d]/58">Claim your place, make a tiny world, and ship something unforgettable.</p>

        {isSuccess ? (
          <div className="mt-8 rounded-2xl border border-[#0b807b]/20 bg-[#eaf6f2] p-6 text-center"><CheckCircle2 className="mx-auto h-10 w-10 text-[#0b807b]" /><p role="status" className="mt-4 text-sm leading-6 text-[#17614f]">{status.message}</p></div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-3.5">
            <Field label="Full name"><input required minLength="2" maxLength="80" name="name" value={form.name} onChange={update} className={inputClass} autoComplete="name" placeholder="Enter your name" /></Field>
            <Field label="Email address"><input required type="email" name="email" value={form.email} onChange={update} className={inputClass} autoComplete="email" placeholder="Enter email" /></Field>
            <Field label="Your track"><select name="track" value={form.track} onChange={update} className={inputClass}><option value="">Choose later</option><option value="game-jam">Game Jam</option></select></Field>
            <Field label="Create password"><div className="relative"><input required minLength="12" name="password" value={form.password} onChange={update} className={inputClass} autoComplete="new-password" type={showPassword ? 'text' : 'password'} placeholder="12+ characters" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#171a1d]/38 transition hover:text-[#0b807b]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></Field>
            <Field label="Confirm password"><input required minLength="12" name="confirmPassword" value={form.confirmPassword} onChange={update} className={inputClass} autoComplete="new-password" type="password" placeholder="Repeat password" /></Field>
            <p className="rounded-xl bg-[#f1f4f2] px-3 py-2 text-[10px] leading-5 text-[#171a1d]/55">{passwordRequirements.join(' · ')}</p>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#f1f4f2] p-3 text-[11px] leading-5 text-[#171a1d]/65"><input required type="checkbox" name="terms" checked={form.terms} onChange={update} className="mt-0.5 h-3.5 w-3.5 rounded border-[#9ca8a4] accent-[#0b807b]" /><span>I agree to the <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0b807b] underline">Terms of Use</a> and confirm that I will build in good faith.</span></label>
            <button type="submit" disabled={busy || !form.terms} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006f7c] via-[#0b8f90] to-[#075c6b] px-5 py-3.5 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40">{busy ? 'Creating account…' : 'Register now'} <ArrowRight className="h-4 w-4" /></button>
          </form>
        )}

        {!isSuccess && status.message && <p role="alert" className="mt-4 rounded-xl border border-[#a8494b]/20 bg-[#fff0ef] px-3.5 py-3 text-xs leading-5 text-[#8d373b]">{status.message}</p>}
        {!isSuccess && <AuthSocialOptions disabled={busy} />}
      </div>
    </AuthLayout>
  );
}
