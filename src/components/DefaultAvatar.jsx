import { useId } from 'react';
import { profileColorFor } from '../lib/profileColor';

function shade(hex, factor) {
  const value = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#57b29a';
  const channels = [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16));
  return `rgb(${channels.map((channel) => Math.round(factor < 0 ? channel * (1 + factor) : channel + (255 - channel) * factor)).join(' ')})`;
}

export default function DefaultAvatar({ color, className = '' }) {
  const id = useId().replace(/:/g, '');
  const base = color || profileColorFor();
  return <svg className={className} viewBox="0 0 100 100" role="img" aria-label="Default profile avatar" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id={`${id}-field`} cx="38%" cy="24%" r="85%"><stop stopColor={shade(base, .68)} /><stop offset=".58" stopColor={shade(base, .12)} /><stop offset="1" stopColor={shade(base, -.55)} /></radialGradient>
      <radialGradient id={`${id}-orb`} cx="34%" cy="19%" r="78%"><stop stopColor={shade(base, .92)} /><stop offset=".23" stopColor={shade(base, .42)} /><stop offset=".62" stopColor={shade(base, -.16)} /><stop offset=".88" stopColor={shade(base, -.68)} /><stop offset="1" stopColor={shade(base, .18)} /></radialGradient>
      <linearGradient id={`${id}-shine`} x1="0" y1="0" x2=".8" y2="1"><stop stopColor="white" stopOpacity=".95" /><stop offset=".62" stopColor="white" stopOpacity=".18" /><stop offset="1" stopColor="white" stopOpacity="0" /></linearGradient>
    </defs>
    <rect width="100" height="100" fill={`url(#${id}-field)`} />
    <ellipse cx="50" cy="104" rx="43" ry="34" fill={`url(#${id}-orb)`} />
    <circle cx="50" cy="37" r="28" fill={`url(#${id}-orb)`} />
    <ellipse cx="39" cy="19" rx="17" ry="5" transform="rotate(-31 39 19)" fill={`url(#${id}-shine)`} />
    <ellipse cx="50" cy="61" rx="15" ry="2" fill="white" opacity=".38" />
    <path d="M27 86c8-18 37-24 52-3" fill="none" stroke="white" strokeOpacity=".45" strokeWidth="2" />
  </svg>;
}
