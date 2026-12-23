import { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import AuthLayout from './AuthLayout';
import AuthSocialOptions from './AuthSocialOptions';
import { registerWithPassword, validatePassword } from '../lib/auth';
import { savePendingInvite } from '../lib/referrals';

const inputClass = 'auth-input mt-2.5 w-full rounded-xl border border-[#dce1df] bg-[#f7f8f6] px-5 py-4 text-base font-semibold text-[#171a1d] outline-none transition placeholder:font-medium placeholder:text-[#77807e] focus:border-[#0b807b] focus:bg-white focus:ring-4 focus:ring-[#0b807b]/10';

function Field({ label, children, className = '' }) {
  return <label className={`auth-field block text-xs font-semibold tracking-[.02em] text-[#171a1d] ${className}`}>{label}{children}</label>;
}

export default function RegisterPage({ onBack, onAuthenticated }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '', referralCode: '', terms: false });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ kind: '', message: '' });

  const update = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    if (name === 'referralCode') savePendingInvite(value);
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
    if (result.confirmationRequired) return setStatus({ kind: 'success', message: 'Your account is awaiting email confirmation. If no message arrives, contact contact@axolotl.co.in for help.' });

    setStatus({ kind: 'success', message: 'Your account is ready. Taking you to your projects…' });
    window.setTimeout(onAuthenticated, 500);
  };

  const isSuccess = status.kind === 'success';

  return (
    <AuthLayout register onBack={onBack} redesign="register">
      <div className="auth-page-content mx-auto my-auto w-full max-w-[38rem]">
        <h1 className="auth-title font-malevice text-[clamp(2.8rem,4vw,4rem)] font-black leading-[.88] tracking-tight">JOIN THE JAM.</h1>

        {isSuccess ? (
          <div className="mt-8 rounded-2xl border border-[#0b807b]/20 bg-[#eaf6f2] p-6 text-center"><CheckCircle2 className="mx-auto h-10 w-10 text-[#0b807b]" /><p role="status" className="mt-4 text-sm leading-6 text-[#17614f]">{status.message}</p></div>
        ) : (
          <form onSubmit={submit} className="auth-register-form mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Full name"><input required minLength="2" maxLength="80" name="name" value={form.name} onChange={update} className={inputClass} autoComplete="name" placeholder="Enter your name" /></Field>
            <Field label="Email address"><input required type="email" name="email" value={form.email} onChange={update} className={inputClass} autoComplete="email" placeholder="Enter email" /></Field>
            <Field label="Create password"><div className="relative mt-2.5"><input required minLength="12" name="password" value={form.password} onChange={update} className={`${inputClass} mt-0 pr-14`} autoComplete="new-password" type={showPassword ? 'text' : 'password'} placeholder="12+ characters" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="auth-visibility absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#171a1d]/55 transition hover:bg-[#eaf2ee] hover:text-[#0b807b]">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div></Field>
            <Field label="Confirm password"><input required minLength="12" name="confirmPassword" value={form.confirmPassword} onChange={update} className={inputClass} autoComplete="new-password" type="password" placeholder="Repeat password" /></Field>
            <Field label="Referral or invite code (optional)" className="sm:col-span-2"><input maxLength="100" name="referralCode" value={form.referralCode} onChange={update} className={inputClass} autoComplete="off" placeholder="Enter a code" /></Field>
            <label className="auth-terms flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#f1f4f2] p-3 text-[11px] leading-5 text-[#171a1d]/65 sm:col-span-2"><input required type="checkbox" name="terms" checked={form.terms} onChange={update} className="mt-0.5 h-3.5 w-3.5 rounded border-[#9ca8a4] accent-[#0b807b]" /><span>I agree to the <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0b807b] underline">Terms of Use</a> and confirm that I will build in good faith.</span></label>
            <button type="submit" disabled={busy || !form.terms} className="auth-primary flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006f7c] via-[#0b8f90] to-[#075c6b] px-5 py-3.5 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-2">{busy ? 'Creating account…' : 'Register now'} <ArrowRight className="h-4 w-4" /></button>
          </form>
        )}

        {!isSuccess && status.message && <p role="alert" className="mt-4 rounded-xl border border-[#a8494b]/20 bg-[#fff0ef] px-3.5 py-3 text-xs leading-5 text-[#8d373b]">{status.message}</p>}
        {!isSuccess && <AuthSocialOptions disabled={busy} />}
      </div>
    </AuthLayout>
  );
}
