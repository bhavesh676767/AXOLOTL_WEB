export const suggestedProfileColors = [
  '#e87465', '#efb43a', '#a2bd56', '#57b29a',
  '#5dadd6', '#777bd2', '#af78cc', '#dd78ac',
];

export function defaultProfileColor(id = '') {
  const hex = id.replace(/[^0-9a-f]/gi, '').slice(0, 6);
  return /^#[0-9a-f]{6}$/i.test(`#${hex}`) ? `#${hex}` : '#57b29a';
}

export function profileColorFor(profile) {
  return profile?.profile_color || defaultProfileColor(profile?.id);
}

export function profileTint(color) {
  const value = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#57b29a';
  const channels = [1, 3, 5].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
  return `rgb(${channels.map((channel) => Math.round(255 * .7 + channel * .3)).join(',')})`;
}
