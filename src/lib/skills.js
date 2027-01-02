export const MIN_SKILLS = 5;
export const MAX_SKILLS = 12;

export const skillSuggestions = [
  '2D Art', '3D Art', 'Animation', 'Audio Design', 'Blender', 'C#', 'C++',
  'Character Design', 'Creative Writing', 'CSS', 'Game Design', 'Git',
  'Godot', 'Graphic Design', 'HTML', 'Illustration', 'JavaScript',
  'Level Design', 'Lua', 'Marketing', 'Music Production', 'Narrative Design',
  'Pixel Art', 'Playtesting', 'Prototyping', 'Python', 'React', 'Sound Design',
  'Storytelling', 'UI Design', 'Unity', 'Unreal Engine', 'UX Design',
  'Video Editing', 'Visual Effects', 'Web Development', 'Writing',
];

export function cleanSkill(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

export function validateSkills(values) {
  if (!Array.isArray(values) || values.length < MIN_SKILLS || values.length > MAX_SKILLS) {
    throw new Error(`Add at least ${MIN_SKILLS} skills (up to ${MAX_SKILLS}).`);
  }
  const cleaned = values.map(cleanSkill);
  if (cleaned.some((value) => value.length < 2 || value.length > 32 || /[\x00-\x1f<>]/.test(value) || !/[\p{L}\p{N}]/u.test(value))) {
    throw new Error('Each skill needs 2–32 readable characters.');
  }
  if (new Set(cleaned.map((value) => value.toLocaleLowerCase())).size !== cleaned.length) {
    throw new Error('Add each skill only once.');
  }
  return cleaned;
}

export function skillTagStyle(color) {
  const hex = /^#[\da-f]{6}$/i.test(color || '') ? color : '#57b29a';
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const luminance = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const brightness = luminance[0] * 0.2126 + luminance[1] * 0.7152 + luminance[2] * 0.0722;
  return { backgroundColor: hex, color: brightness > 0.38 ? '#111317' : '#fffdf7' };
}
