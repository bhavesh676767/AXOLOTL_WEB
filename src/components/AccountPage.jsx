import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LogOut } from 'lucide-react';
import AuthLayout from './AuthLayout';
import AuthSocialOptions from './AuthSocialOptions';
import { sendPasswordRecovery, signInWithPassword, signOut, updatePassword, validatePassword } from '../lib/auth';
import { navigateTo } from '../utils/navigation';

const inputClass = 'auth-input mt-2.5 w-full rounded-xl border border-[#dce1df] bg-[#f7f8f6] px-5 py-4 text-base font-semibold text-[#171a1d] outline-none transition placeholder:font-medium placeholder:text-[#77807e] focus:border-[#0b807b] focus:bg-white focus:ring-4 focus:ring-[#0b807b]/10';

function Field({ label, children }) {
  return <label className="auth-field block text-xs font-semibold tracking-[.02em] text-[#171a1d]">{label}{children}</label>;
}

function Feedback({ status }) {
  if (!status.message) return null;
  const isError = status.kind === 'error';
  return <p role={isError ? 'alert' : 'status'} className={`mt-5 rounded-xl border px-3.5 py-3 text-xs leading-5 ${isError ? 'border-[#a8494b]/20 bg-[#fff0ef] text-[#8d373b]' : 'border-[#0b807b]/20 bg-[#eaf6f2] text-[#17614f]'}`}>{status.message}</p>;
}

export default function AccountPage({ mode = 'sign-in', onBack, onAuthenticated, user }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ kind: '', message: '' });
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';
  const isProjects = mode === 'projects';
  const heading = isProjects ? <>YOUR<br />PROJECTS.</> : isForgot ? <>RESET<br />PASSWORD.</> : isReset ? <>NEW<br />PASSWORD.</> : <>WELCOME BACK.</>;

  const submit = async (event) => {
    event.preventDefault();
    setStatus({ kind: '', message: '' });

    if (isReset) {
      const passwordError = validatePassword(password);
      if (passwordError) return setStatus({ kind: 'error', message: passwordError });
      if (password !== confirmPassword) return setStatus({ kind: 'error', message: 'Your new passwords do not match.' });
      setBusy(true);
      const result = await updatePassword(password);
      setBusy(false);
      if (result.error) return setStatus({ kind: 'error', message: result.error });
      setStatus({ kind: 'success', message: 'Your password has been updated. Taking you to your projects…' });
      window.setTimeout(onAuthenticated, 600);
      return;
    }

    setBusy(true);
    const result = isForgot ? await sendPasswordRecovery(email) : await signInWithPassword({ email, password });
    setBusy(false);

    if (result.error) return setStatus({ kind: 'error', message: result.error });
    if (isForgot) return setStatus({ kind: 'success', message: 'If that email has an account, a recovery link is on its way.' });

    setStatus({ kind: 'success', message: 'Signed in. Taking you to your projects…' });
    window.setTimeout(onAuthenticated, 350);
  };

  const leaveProjects = async () => {
    setBusy(true);
    const result = await signOut();
    setBusy(false);
    if (result.error) return setStatus({ kind: 'error', message: result.error });
    navigateTo('#sign-in');
  };

  return (
    <AuthLayout onBack={onBack} redesign={mode === 'sign-in' ? 'login' : null}>
      <div className="auth-page-content mx-auto my-auto w-full max-w-[38rem]">
        <h1 className="auth-title font-malevice text-[clamp(3rem,4.3vw,4.4rem)] font-black leading-[.78] tracking-tight">{heading}</h1>
        {mode !== 'sign-in' && <p className="mt-5 text-sm leading-6 text-[#171a1d]/58">{isProjects ? `Signed in as ${user?.email ?? 'builder'}.` : isForgot ? 'Enter your email and we will send a secure recovery link.' : 'Choose a fresh, strong password for your account.'}</p>}

        {isProjects ? (
          <div className="mt-8 rounded-2xl border border-[#0b807b]/15 bg-[#eff7f4] p-5">
            <p className="text-sm font-bold text-[#075c6b]">Your builder space is secured.</p>
            <p className="mt-2 text-xs leading-5 text-[#17614f]">Game submissions and project tools will appear here as the jam opens.</p>
            <button type="button" disabled={busy} onClick={leaveProjects} className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#075c6b] hover:underline disabled:opacity-50"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
          </div>
        ) : (
          <form onSubmit={submit} className="auth-login-form mt-5 space-y-3">
            {!isReset && <Field label="Email address"><input className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} type="email" required autoComplete="email" placeholder="Enter email" /></Field>}
            {!isForgot && <Field label={isReset ? 'New password' : 'Password'}><div className="relative mt-2.5"><input className={`${inputClass} mt-0 pr-14`} value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} required autoComplete={isReset ? 'new-password' : 'current-password'} minLength="12" placeholder={isReset ? 'Create a strong password' : 'Enter password'} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="auth-visibility absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#171a1d]/55 transition hover:bg-[#eaf2ee] hover:text-[#0b807b]">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div></Field>}
            {isReset && <Field label="Confirm new password"><input className={inputClass} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} type="password" required autoComplete="new-password" minLength="12" placeholder="Repeat new password" /></Field>}
            {!isForgot && !isReset && <div className="flex justify-end pt-0.5 text-[11px] text-[#171a1d]/60"><button type="button" onClick={() => navigateTo('#forgot-password')} className="font-semibold text-[#0b807b] hover:underline">Forgot password?</button></div>}
            <button type="submit" disabled={busy} className="auth-primary mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006f7c] via-[#0b8f90] to-[#075c6b] px-5 py-3.5 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55">{busy ? 'Working…' : isForgot ? 'Send recovery link' : isReset ? 'Update password' : 'Sign in'} <ArrowRight className="h-4 w-4" /></button>
          </form>
        )}

        {!isProjects && <Feedback status={status} />}
        {!isForgot && !isReset && !isProjects && <><p className="auth-register-prompt mt-4 text-center text-[11px] text-[#171a1d]/52">Don&apos;t have an account? <button type="button" onClick={() => navigateTo('#register')} className="font-bold text-[#0b807b] hover:underline">Register for the jam</button></p><AuthSocialOptions disabled={busy} /></>}
      </div>
    </AuthLayout>
  );
}
