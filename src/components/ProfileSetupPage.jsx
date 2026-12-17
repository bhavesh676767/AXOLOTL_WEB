import { useState } from 'react';
import { ArrowRight, Check, CircleHelp, Crown, Flame, Sparkles, Target } from 'lucide-react';
import AuthLayout from './AuthLayout';
import AvatarEditor from './AvatarEditor';
import { saveMemberProfile, skillLevels } from '../lib/profile';
import { navigateTo } from '../utils/navigation';

const icons = { circle: CircleHelp, sparkles: Sparkles, target: Target, flame: Flame, crown: Crown };
const colors = {
  slate: 'text-[#526477] bg-[#eef1f5] border-[#c9d3dd]',
  blue: 'text-[#315bc3] bg-[#edf2ff] border-[#c6d4fa]',
  teal: 'text-[#087a70] bg-[#e7f7f2] border-[#a9ddd1]',
  orange: 'text-[#b45418] bg-[#fff1e5] border-[#f2c79e]',
  purple: 'text-[#733dab] bg-[#f4ebff] border-[#d9bbee]',
};
const fieldClass = 'mt-2 w-full rounded-xl border border-[#dce1df] bg-[#f7f8f6] px-4 py-3.5 text-sm font-semibold text-[#171a1d] outline-none transition placeholder:font-medium placeholder:text-[#818b89] focus:border-[#0b807b] focus:bg-white focus:ring-4 focus:ring-[#0b807b]/10';

export default function ProfileSetupPage({ user, profile, privateDetails, onSaved }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(Boolean(profile));
  const [form, setForm] = useState({
    fullName: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || '',
    age: privateDetails?.age?.toString() || '',
    phone: privateDetails?.phone || '',
    bio: profile?.bio || '',
    skillLevel: profile?.skill_level || '',
    avatarBlob: null,
    preview: '',
  });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const next = (event) => {
    event.preventDefault();
    if (form.fullName.trim().length < 2 || form.fullName.trim().length > 80) return setError('Enter your full name.');
    if (!Number.isInteger(Number(form.age)) || Number(form.age) < 1 || Number(form.age) > 120) return setError('Enter a valid age.');
    if (!/^\+?[0-9]{7,15}$/.test(form.phone.replace(/[\s()\-]/g, ''))) return setError('Enter a valid phone number with country code.');
    if (!confirmed) return setError('Confirm your name and email to continue.');
    setError('');
    setStep(1);
  };
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const saved = await saveMemberProfile(user.id, form, profile?.avatar_path);
      onSaved(saved);
      navigateTo('#projects');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };

  return <AuthLayout register onBack={() => navigateTo(profile ? '#projects' : '')}>
    <div className="mx-auto my-auto w-full max-w-[38rem]">
      <div className="flex items-center justify-between gap-4"><span className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#0b807b]">{profile ? 'Edit profile' : 'One quick setup'}</span><span className="text-xs font-bold text-[#788480]">{step + 1} / 2</span></div>
      <h1 className="mt-3 font-malevice text-[clamp(2.6rem,4vw,3.8rem)] font-black leading-[.9]">{step === 0 ? 'YOUR DETAILS.' : 'YOUR VIBE.'}</h1>
      {step === 0 ? <form onSubmit={next} className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4 sm:col-span-2"><AvatarEditor name={form.fullName} currentPath={profile?.avatar_path} preview={form.preview} onChange={(blob, preview) => setForm((current) => ({ ...current, avatarBlob: blob, preview }))} /><div><p className="text-sm font-bold">Profile photo</p><p className="mt-1 text-xs leading-5 text-[#71807a]">Optional. Tap to upload and adjust.</p></div></div>
        <label className="text-xs font-bold">Full name<input autoFocus required maxLength="80" autoComplete="name" value={form.fullName} onChange={(event) => update('fullName', event.target.value)} className={fieldClass} placeholder="Your full name" /></label>
        <label className="text-xs font-bold">Email<input readOnly value={user.email || ''} className={`${fieldClass} cursor-default text-[#596662]`} aria-description="Email comes from your signed-in account" /></label>
        <label className="text-xs font-bold">Age<input required type="number" inputMode="numeric" min="1" max="120" value={form.age} onChange={(event) => update('age', event.target.value)} className={fieldClass} placeholder="Your age" /></label>
        <label className="text-xs font-bold">Phone number<input required type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} className={fieldClass} placeholder="+91 9876543210" /></label>
        <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#52605c] sm:col-span-2"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="h-4 w-4 accent-[#0b807b]" /> Name and email look right</label>
        <button type="submit" className="flex items-center justify-center gap-2 rounded-xl bg-[#0b6a6d] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#08575a] sm:col-span-2">Continue <ArrowRight className="h-4 w-4" /></button>
      </form> : <form onSubmit={submit} className="mt-6">
        <p className="text-sm font-bold">Pick your skill level</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">{skillLevels.map((option) => { const Icon = icons[option.icon]; return <button key={option.value} type="button" onClick={() => update('skillLevel', option.value)} aria-pressed={form.skillLevel === option.value} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left text-xs font-bold transition hover:scale-[1.01] ${colors[option.tone]} ${form.skillLevel === option.value ? 'ring-2 ring-[#0b807b] ring-offset-2' : ''}`}><Icon className="h-5 w-5 shrink-0" /><span className="flex-1">{option.label}</span>{form.skillLevel === option.value && <Check className="h-4 w-4" />}</button>; })}</div>
        <label className="mt-5 block text-xs font-bold">A little about you <span className="font-medium text-[#87918d]">optional</span><textarea value={form.bio} onChange={(event) => update('bio', event.target.value)} maxLength="240" rows="2" className={`${fieldClass} resize-none`} placeholder="What do you love to make?" /></label>
        <div className="mt-5 flex gap-2"><button type="button" onClick={() => setStep(0)} className="rounded-xl border border-[#ccd6d2] px-5 py-3.5 text-sm font-bold hover:bg-[#f2f6f4]">Back</button><button type="submit" disabled={busy || !form.skillLevel} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0b6a6d] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#08575a] disabled:cursor-not-allowed disabled:opacity-45">{busy ? 'Saving…' : profile ? 'Save profile' : 'Join the Assembly'} <ArrowRight className="h-4 w-4" /></button></div>
      </form>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff0ef] px-4 py-3 text-xs font-semibold text-[#9c3131]">{error}</p>}
      <p className="mt-4 text-[11px] leading-5 text-[#82908a]">Your age, phone, and email stay private. Assembly members see your name, photo, bio, and skill level.</p>
    </div>
  </AuthLayout>;
}
