import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { cleanSkill, MAX_SKILLS, MIN_SKILLS, skillSuggestions, skillTagStyle } from '../lib/skills';

export default function SkillTagEditor({ skills, onChange, color }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState('');
  const matches = useMemo(() => {
    const query = cleanSkill(text).toLocaleLowerCase();
    if (!query) return [];
    return skillSuggestions.filter((item) => item.toLocaleLowerCase().includes(query) && !skills.some((skill) => skill.toLocaleLowerCase() === item.toLocaleLowerCase())).slice(0, 6);
  }, [text, skills]);
  const add = (raw) => {
    const value = cleanSkill(raw);
    if (value.length < 2 || value.length > 32 || /[\x00-\x1f<>]/.test(value) || !/[\p{L}\p{N}]/u.test(value)) {
      setError('Use 2–32 readable characters for each skill.'); return;
    }
    if (skills.some((skill) => skill.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setError('That skill is already on your profile.'); return;
    }
    if (skills.length >= MAX_SKILLS) { setError(`You can add up to ${MAX_SKILLS} skills.`); return; }
    const suggested = skillSuggestions.find((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase());
    onChange([...skills, suggested || value]);
    setText(''); setOpen(false); setActive(-1); setError('');
  };
  return <div className="mt-5">
    <div className="flex items-baseline justify-between gap-3"><label htmlFor="profile-skill-input" className="text-sm font-bold">Your skills <span className="text-[#66746d]">(at least {MIN_SKILLS})</span></label><span aria-live="polite" className={`text-xs font-bold tabular-nums ${skills.length >= MIN_SKILLS ? 'text-[#176947]' : 'text-[#66746d]'}`}>{skills.length}/{MAX_SKILLS}</span></div>
    <div className="relative mt-2 rounded-2xl border-2 border-[#171717] bg-[#f7f8f6] p-2 transition-colors focus-within:bg-white focus-within:ring-4 focus-within:ring-[#0b807b]/10">
      <div className="flex flex-wrap gap-1.5">{skills.map((skill) => <span key={skill} className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#171717] py-1 pl-2.5 pr-1 text-xs font-bold" style={skillTagStyle(color)}><span className="truncate">{skill}</span><button type="button" onClick={() => onChange(skills.filter((item) => item !== skill))} aria-label={`Remove ${skill}`} className="rounded-full p-1 transition hover:bg-black/15 focus-visible:outline-2 focus-visible:outline-offset-1"><X className="h-3.5 w-3.5" /></button></span>)}</div>
      <div className="mt-1 flex items-center gap-2"><input id="profile-skill-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded={open && matches.length > 0} aria-controls="skill-suggestions" autoComplete="off" maxLength={32} value={text} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 100)} onChange={(event) => { setText(event.target.value); setOpen(true); setActive(-1); setError(''); }} onKeyDown={(event) => {
        if (event.key === 'ArrowDown' && matches.length) { event.preventDefault(); setOpen(true); setActive((index) => (index + 1) % matches.length); }
        else if (event.key === 'ArrowUp' && matches.length) { event.preventDefault(); setActive((index) => index < 0 ? matches.length - 1 : (index + matches.length - 1) % matches.length); }
        else if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add(open && active >= 0 && active < matches.length ? matches[active] : text); }
        else if (event.key === 'Escape') setOpen(false);
        else if (event.key === 'Backspace' && !text && skills.length) onChange(skills.slice(0, -1));
      }} placeholder={skills.length ? 'Add another skill' : 'Try Game Design, Unity, Pixel Art…'} className="min-h-10 min-w-0 flex-1 bg-transparent px-2 text-sm font-medium outline-none placeholder:text-[#81908a]" /><button type="button" onClick={() => add(text)} disabled={!text.trim()} aria-label="Add skill" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#171717] text-white transition hover:bg-[#343a38] disabled:opacity-40"><Plus className="h-4 w-4" /></button></div>
      {open && matches.length > 0 && <div id="skill-suggestions" role="listbox" aria-label="Suggested skills" className="absolute left-0 right-0 top-full z-40 mt-2 max-h-56 overflow-y-auto rounded-xl border-2 border-[#171717] bg-white p-1.5 shadow-lg">{matches.map((item, index) => <button key={item} type="button" role="option" aria-selected={active === index} onMouseDown={(event) => event.preventDefault()} onClick={() => add(item)} className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold ${active === index ? 'bg-[#e7f2ec]' : 'hover:bg-[#f2f5f1]'}`}>{item}</button>)}</div>}
    </div>
    <p className="mt-2 text-xs text-[#66746d]">Choose a suggestion or type your own. Press Enter to add.</p>
    {error && <p role="alert" className="mt-1 text-xs font-semibold text-[#a33e3e]">{error}</p>}
  </div>;
}
