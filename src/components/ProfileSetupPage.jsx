import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import AuthLayout from './AuthLayout';
import AvatarEditor from './AvatarEditor';
import { avatarUrl, loadMyProfile, saveMemberProfile, skillLevels } from '../lib/profile';
import { claimPendingInvite } from '../lib/referrals';
import { defaultProfileColor, profileTint, suggestedProfileColors } from '../lib/profileColor';
import { normalizeSocialUrl, socialLinkInfo } from '../lib/socialLinks';
import { supabase } from '../lib/supabase';
import { navigateTo } from '../utils/navigation';

const colors = {
  slate: 'text-[#526477] bg-[#eef1f5] border-[#c9d3dd]',
  blue: 'text-[#315bc3] bg-[#edf2ff] border-[#c6d4fa]',
  teal: 'text-[#087a70] bg-[#e7f7f2] border-[#a9ddd1]',
  orange: 'text-[#b45418] bg-[#fff1e5] border-[#f2c79e]',
  purple: 'text-[#733dab] bg-[#f4ebff] border-[#d9bbee]',
};
const fieldClass = 'profile-edit-field mt-2 w-full rounded-xl border border-[#dce1df] bg-[#f7f8f6] px-4 py-3.5 text-sm font-semibold text-[#171a1d] outline-none transition placeholder:font-medium placeholder:text-[#818b89] focus:border-[#0b807b] focus:bg-white focus:ring-4 focus:ring-[#0b807b]/10';
const presets = Array.from({ length: 14 }, (_, index) => `preset:${String(index + 1).padStart(2, '0')}`);

export default function ProfileSetupPage({ user, profile, privateDetails, onSaved }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [skillOpen, setSkillOpen] = useState(false);
  const [presetPreview, setPresetPreview] = useState(null);
  const [presetZoom, setPresetZoom] = useState(1);
  const skillRef = useRef(null);
  const presetListRef = useRef(null);
  const [confirmed, setConfirmed] = useState(Boolean(profile));
  const [form, setForm] = useState({
    fullName: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || '',
    email: user.email || '',
    age: privateDetails?.age?.toString() || '',
    phone: privateDetails?.phone || '',
    bio: profile?.bio || '',
    skillLevel: profile?.skill_level || '',
    socialLinks: profile?.social_links || [],
    profileColor: profile?.profile_color || defaultProfileColor(user.id),
    dashboardIntroSeen: privateDetails?.dashboard_intro_seen || false,
    showContactPreview: privateDetails?.show_contact_preview || false,
    avatarBlob: null,
    avatarPreset: profile?.avatar_path?.startsWith('preset:') ? profile.avatar_path : null,
    avatarRemove: false,
    preview: '',
  });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const photoPreview = form.avatarRemove ? '' : form.preview || avatarUrl(form.avatarPreset || profile?.avatar_path);
  useEffect(() => {
    const close = (event) => { if (!skillRef.current?.contains(event.target)) setSkillOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  useEffect(() => {
    if (!presetPreview) return undefined;
    const close = (event) => { if (event.key === 'Escape') setPresetPreview(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [presetPreview]);
  const addLink = () => {
    try {
      const url = normalizeSocialUrl(linkInput);
      if (form.socialLinks.includes(url)) throw new Error('That link is already on your profile.');
      if (form.socialLinks.length >= 12) throw new Error('You can add up to 12 links.');
      update('socialLinks', [...form.socialLinks, url]);
      setLinkInput('');
      setError('');
    } catch (failure) { setError(failure.message); }
  };
  const next = (event) => {
    event.preventDefault();
    if (form.fullName.trim().length < 2 || form.fullName.trim().length > 80) return setError('Enter your full name.');
    if (!Number.isInteger(Number(form.age)) || Number(form.age) < 1 || Number(form.age) > 120) return setError('Enter a valid age.');
    if (!/^\+?[0-9]{7,15}$/.test(form.phone.replace(/[\s()\-]/g, ''))) return setError('Enter a valid phone number with country code.');
    if (!profile && !confirmed) return setError('Confirm your name and email to continue.');
    setError('');
    setStep(1);
  };
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const pendingUrl = linkInput.trim() ? normalizeSocialUrl(linkInput) : null;
      const socialLinks = pendingUrl && !form.socialLinks.includes(pendingUrl) ? [...form.socialLinks, pendingUrl] : form.socialLinks;
      await saveMemberProfile(user.id, { ...form, socialLinks }, profile?.avatar_path);
      const inviteResult = profile ? 'none' : await claimPendingInvite();
      onSaved(await loadMyProfile(user.id));
      if (inviteResult === 'invalid') { setNotice('Profile saved. That invite code was not recognized.'); return; }
      if (profile && form.email.trim().toLowerCase() !== user.email?.toLowerCase()) {
        const { error: emailError } = await supabase.auth.updateUser({ email: form.email.trim().toLowerCase() });
        if (emailError) { setError('Your profile was saved, but we could not request the email change. Try again.'); return; }
        setNotice('Profile saved. Confirm your new email using the link sent to your inbox.');
        return;
      }
      navigateTo(profile ? '#projects' : '#payment');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };

  return <AuthLayout register profileEdit={Boolean(profile)} onBack={() => navigateTo(profile ? '#projects' : '')}>
    <div className="profile-edit-content mx-auto my-auto w-full max-w-[38rem]">
      <div className="flex items-center justify-between gap-4"><span className="profile-edit-kicker text-[11px] font-extrabold uppercase tracking-[.18em] text-[#0b807b]">{profile ? 'Edit profile' : 'One quick setup'}</span><span className="profile-edit-step text-xs font-bold text-[#788480]">{step + 1} / 2</span></div>
      <h1 className="profile-edit-title mt-3 font-malevice text-[clamp(2.6rem,4vw,3.8rem)] font-black leading-[.9]">{step === 0 ? 'YOUR DETAILS.' : 'YOUR VIBE.'}</h1>
      {step === 0 ? <form onSubmit={next} className="profile-details-form mt-6 grid gap-4 sm:grid-cols-2">
        <div className="profile-photo-card flex items-center gap-4 sm:col-span-2"><AvatarEditor name={form.fullName} currentPath={form.avatarRemove ? null : profile?.avatar_path} preview={form.preview || (form.avatarPreset ? avatarUrl(form.avatarPreset) : '')} onChange={(blob, preview) => setForm((current) => ({ ...current, avatarBlob: blob, avatarPreset: null, avatarRemove: false, preview }))} /><div><p className="text-sm font-bold">Profile photo</p><p className="mt-1 text-xs leading-5 text-[#71807a]">Upload and adjust, or choose a preset below.</p>{(profile?.avatar_path || form.avatarPreset || form.avatarBlob) && !form.avatarRemove && <button type="button" onClick={() => setForm((current) => ({ ...current, avatarBlob: null, avatarPreset: null, avatarRemove: true, preview: '' }))} className="mt-1.5 text-[11px] font-semibold text-[#a04747] hover:underline">Remove photo</button>}</div></div>
        <div className="profile-presets min-w-0 sm:col-span-2"><p className="mb-2 text-[11px] font-bold text-[#596862]">Choose a preset</p><div className="flex min-w-0 items-center gap-2"><button type="button" onClick={() => presetListRef.current?.scrollBy({ left: -260, behavior: 'smooth' })} aria-label="Previous profile photo presets" className="profile-preset-arrow flex h-8 w-7 shrink-0 items-center justify-center"><ChevronLeft className="h-5 w-5" /></button><div ref={presetListRef} role="group" aria-label="Profile photo presets" tabIndex="0" className="profile-preset-list flex min-w-0 flex-1 gap-2 overflow-x-auto pb-2">{presets.map((preset, index) => <button key={preset} type="button" onClick={() => { setPresetZoom(1); setPresetPreview(preset); }} aria-label={`Preview profile photo preset ${index + 1}`} aria-pressed={form.avatarPreset === preset} className={`profile-preset-thumb h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 bg-[#f0f3ef] transition hover:scale-105 ${form.avatarPreset === preset ? 'border-[#171717]' : 'border-transparent'}`}><img src={avatarUrl(preset)} alt="" loading="lazy" decoding="async" width="56" height="56" className="h-full w-full object-contain" /></button>)}</div><button type="button" onClick={() => presetListRef.current?.scrollBy({ left: 260, behavior: 'smooth' })} aria-label="Next profile photo presets" className="profile-preset-arrow flex h-8 w-7 shrink-0 items-center justify-center"><ChevronRight className="h-5 w-5" /></button></div></div>
        <label className="text-xs font-bold">Full name<input autoFocus required maxLength="80" autoComplete="name" value={form.fullName} onChange={(event) => update('fullName', event.target.value)} className={fieldClass} placeholder="Your full name" /></label>
        <label className="text-xs font-bold">Email<input required type="email" readOnly={!profile} autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} className={`${fieldClass} ${profile ? '' : 'cursor-default text-[#596662]'}`} aria-description={profile ? 'Email changes need confirmation' : 'Email comes from your signed-in account'} /></label>
        <label className="text-xs font-bold">Age<input required type="number" inputMode="numeric" min="1" max="120" value={form.age} onChange={(event) => update('age', event.target.value)} className={fieldClass} placeholder="Your age" /></label>
        <label className="text-xs font-bold">Phone number<input required type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} className={fieldClass} placeholder="+91 9876543210" /></label>
        {!profile && <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#52605c] sm:col-span-2"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="h-4 w-4 accent-[#0b807b]" /> Name and email look right</label>}
        <button type="submit" className="profile-primary-button flex items-center justify-center gap-2 rounded-xl bg-[#0b6a6d] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#08575a] sm:col-span-2">Continue <ArrowRight className="h-4 w-4" /></button>
      </form> : <form onSubmit={submit} className="profile-vibe-form mt-6">
        <div className="profile-preview-card mb-6 flex items-center gap-3 rounded-2xl border border-[#dce1df] bg-[#f7f8f6] p-2.5 pr-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xl font-black text-[#171a1d]" style={{ backgroundColor: profileTint(form.profileColor) }}>{photoPreview ? <img src={photoPreview} alt="Profile photo preview" className={`h-full w-full ${form.avatarPreset ? 'object-contain' : 'object-cover'}`} /> : form.fullName.trim().charAt(0).toUpperCase()}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-extrabold">{form.fullName || 'Your profile'}</span><span className="block text-xs text-[#77847e]">Profile preview</span></span>
          <button type="button" onClick={() => setStep(0)} className="profile-change-photo shrink-0 rounded-full border border-[#cbd7d1] px-3 py-2 text-xs font-bold transition hover:bg-white">Change photo</button>
        </div>
        <p className="text-sm font-bold">Pick your skill level</p>
        <div ref={skillRef} className="profile-skill relative mt-3"><button type="button" aria-haspopup="listbox" aria-expanded={skillOpen} aria-label="Skill level" onClick={() => setSkillOpen((open) => !open)} onKeyDown={(event) => { if (event.key === 'Escape') setSkillOpen(false); if (event.key === 'ArrowDown') { event.preventDefault(); setSkillOpen(true); } }} className="flex min-h-[3.25rem] w-full items-center gap-3 rounded-xl border border-[#dce1df] bg-[#f7f8f6] px-4 py-3 text-left text-sm font-bold text-[#171a1d] focus:border-[#0b807b] focus:outline-none focus:ring-4 focus:ring-[#0b807b]/10">{(() => { const selected = skillLevels.find((option) => option.value === form.skillLevel); if (!selected) return <span className="flex-1 text-[#7b8781]">Choose your level</span>; return <span className="flex-1">{selected.label}</span>; })()}<ChevronDown className={`h-4 w-4 shrink-0 text-[#66746d] transition ${skillOpen ? 'rotate-180' : ''}`} /></button>{skillOpen && <div role="listbox" aria-label="Skill levels" className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-xl border border-[#dce1df] bg-white p-1.5 shadow-[0_16px_35px_rgba(18,42,34,.16)]">{skillLevels.map((option) => { return <button key={option.value} type="button" role="option" aria-selected={form.skillLevel === option.value} onClick={() => { update('skillLevel', option.value); setSkillOpen(false); }} className={`mb-1 flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-xs font-bold last:mb-0 ${colors[option.tone]}`}><span className="flex-1">{option.label}</span>{form.skillLevel === option.value && <Check className="h-4 w-4" />}</button>; })}</div>}</div>
        <div className="mt-5"><p className="text-xs font-bold">Profile color</p><div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Suggested profile colors">{suggestedProfileColors.map((color) => <button key={color} type="button" onClick={() => update('profileColor', color)} aria-label={`Choose profile color ${color}`} aria-pressed={form.profileColor === color} className={`h-8 w-8 rounded-full border-2 border-white shadow-sm transition hover:scale-110 ${form.profileColor === color ? 'ring-2 ring-[#101519] ring-offset-1' : ''}`} style={{ backgroundColor: color }} />)}<label className="relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white bg-gradient-to-br from-pink-300 via-yellow-200 to-cyan-300 shadow-sm" title="Custom color"><span className="sr-only">Custom profile color</span><input type="color" value={form.profileColor} onChange={(event) => update('profileColor', event.target.value)} aria-label="Custom profile color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" /></label></div><div className="mt-3 flex items-center gap-3 rounded-full px-3 py-2 text-xs font-bold" style={{ backgroundColor: profileTint(form.profileColor) }}><span className="h-5 w-5 rounded-full" style={{ backgroundColor: form.profileColor }} /> This is your profile color</div></div>
        <label className="mt-5 block text-xs font-bold">A little about you <span className="font-medium text-[#87918d]">optional</span><textarea value={form.bio} onChange={(event) => update('bio', event.target.value)} maxLength="240" rows="2" className={`${fieldClass} resize-none`} placeholder="What do you love to make?" /></label>
        <div className="mt-5"><label htmlFor="social-link" className="text-xs font-bold">Your links <span className="font-medium text-[#87918d]">optional</span></label><div className="mt-2 flex gap-2"><input id="social-link" type="text" inputMode="url" value={linkInput} onChange={(event) => setLinkInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addLink(); } }} className={`${fieldClass} mt-0 min-w-0 flex-1`} placeholder="instagram.com/you or any website" /><button type="button" onClick={addLink} aria-label="Add link" className="flex w-12 shrink-0 items-center justify-center rounded-xl border border-[#c6d6d0] text-[#0b6a6d] hover:bg-[#eef7f2]"><Plus className="h-5 w-5" /></button></div><div className="mt-2 flex flex-wrap gap-2">{form.socialLinks.map((url) => { const info = socialLinkInfo(url); const Icon = info.icon; return <span key={url} className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#f0f5f2] py-1.5 pl-3 pr-1.5 text-xs font-bold text-[#34423d]"><Icon className="h-4 w-4 shrink-0" style={{ color: info.color }} /><span className="max-w-28 truncate">{info.label}</span><button type="button" onClick={() => update('socialLinks', form.socialLinks.filter((item) => item !== url))} aria-label={`Remove ${info.label} link`} className="rounded-full p-1 hover:bg-[#dce9e2]"><X className="h-3.5 w-3.5" /></button></span>; })}</div></div>
        <button type="button" role="switch" aria-checked={form.showContactPreview} onClick={() => update('showContactPreview', !form.showContactPreview)} className="mt-5 flex w-full items-center gap-3 text-left text-xs text-[#52605c]"><span aria-hidden="true" className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${form.showContactPreview ? 'bg-[#0b807b]' : 'bg-[#b6c2bd]'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${form.showContactPreview ? 'translate-x-[18px]' : 'translate-x-0.5'}`} /></span><span>Show members a masked preview of my email and phone</span></button>
        <div className="mt-5 flex gap-2"><button type="button" onClick={() => setStep(0)} className="rounded-xl border border-[#ccd6d2] px-5 py-3.5 text-sm font-bold hover:bg-[#f2f6f4]">Back</button><button type="submit" disabled={busy || !form.skillLevel} className={`register-pill-glare flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0b6a6d] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#08575a] disabled:cursor-not-allowed disabled:opacity-45`}>{busy ? 'Saving…' : profile ? 'CONFIRM EDIT' : 'Join the Assembly'} <ArrowRight className="h-4 w-4" /></button></div>
      </form>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff0ef] px-4 py-3 text-xs font-semibold text-[#9c3131]">{error}</p>}
      {notice && <div role="status" className="mt-4 rounded-xl bg-[#e6f5ed] px-4 py-3 text-xs font-semibold text-[#0b6a6d]">{notice}<button type="button" onClick={() => navigateTo('#projects')} className="ml-2 underline">Go to dashboard</button></div>}
      <p className="mt-4 text-[11px] leading-5 text-[#82908a]">Your age is visible in Assembly. Full contact details are visible only to you and admins.</p>
      {presetPreview && <div className="fixed inset-0 z-[160] grid place-items-center bg-[#071b1d]/75 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Preview profile photo preset"><div className="w-full max-w-[520px] rounded-[1.5rem] bg-white p-4 shadow-2xl sm:p-6"><div className="flex items-center justify-between"><h2 className="text-base font-extrabold">Preview preset</h2><button type="button" onClick={() => setPresetPreview(null)} aria-label="Close preset preview" className="rounded-lg p-2 hover:bg-[#f0f4f0]"><X className="h-5 w-5" /></button></div><div className="mt-3 flex h-[min(55dvh,420px)] items-center justify-center overflow-hidden rounded-xl bg-[#e9ede9]"><img src={avatarUrl(presetPreview)} alt="Full preset preview" className="max-h-full max-w-full object-contain transition-transform duration-200" style={{ transform: `scale(${presetZoom})` }} /></div><label className="mt-4 block text-xs font-bold text-[#596862]">Zoom image<input type="range" min="0.7" max="2" step="0.05" value={presetZoom} onChange={(event) => setPresetZoom(Number(event.target.value))} className="mt-2 w-full accent-[#0b807b]" /></label><button type="button" onClick={() => { setForm((current) => ({ ...current, avatarPreset: presetPreview, avatarBlob: null, avatarRemove: false, preview: '' })); setPresetPreview(null); }} className="mt-4 w-full rounded-xl bg-[#0b6a6d] px-5 py-3 text-sm font-bold text-white hover:bg-[#08575a]">Use this preset</button></div></div>}
    </div>
  </AuthLayout>;
}
