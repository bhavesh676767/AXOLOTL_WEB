import { skillTagStyle } from '../lib/skills';

export default function SkillTags({ skills, color, limit }) {
  if (!Array.isArray(skills) || !skills.length) return null;
  const shown = limit ? skills.slice(0, limit) : skills;
  const extra = skills.length - shown.length;
  return <span className="inline-flex max-w-full flex-wrap items-center gap-1.5" aria-label={`Skills: ${skills.join(', ')}`}>
    {shown.map((skill) => <span key={skill} className="inline-flex max-w-full items-center truncate rounded-full border border-[#171717] px-2.5 py-1 font-sans text-[11px] font-bold leading-tight sm:text-xs" style={skillTagStyle(color)}>{skill}</span>)}
    {extra > 0 && <span className="rounded-full border border-[#171717] bg-white px-2 py-1 text-[11px] font-bold">+{extra}</span>}
  </span>;
}
