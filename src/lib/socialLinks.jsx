import { ArrowUpRight, Globe2 } from 'lucide-react';
import { FaLinkedin, FaXTwitter } from 'react-icons/fa6';
import {
  SiBluesky, SiDiscord, SiFacebook, SiGithub, SiInstagram,
  SiItchdotio, SiPinterest, SiReddit, SiSteam, SiTelegram,
  SiThreads, SiTiktok, SiTwitch, SiWhatsapp, SiYoutube,
} from 'react-icons/si';

const platforms = [
  { domains: ['instagram.com'], label: 'Instagram', icon: SiInstagram, color: '#ca346e' },
  { domains: ['x.com', 'twitter.com'], label: 'X', icon: FaXTwitter, color: '#121a1c' },
  { domains: ['github.com'], label: 'GitHub', icon: SiGithub, color: '#252d35' },
  { domains: ['linkedin.com'], label: 'LinkedIn', icon: FaLinkedin, color: '#0a66c2' },
  { domains: ['youtube.com', 'youtu.be'], label: 'YouTube', icon: SiYoutube, color: '#ea3223' },
  { domains: ['tiktok.com'], label: 'TikTok', icon: SiTiktok, color: '#111b20' },
  { domains: ['discord.com', 'discord.gg'], label: 'Discord', icon: SiDiscord, color: '#5865f2' },
  { domains: ['itch.io'], label: 'itch.io', icon: SiItchdotio, color: '#fa5c5c' },
  { domains: ['twitch.tv'], label: 'Twitch', icon: SiTwitch, color: '#9146ff' },
  { domains: ['reddit.com'], label: 'Reddit', icon: SiReddit, color: '#ff4500' },
  { domains: ['bsky.app'], label: 'Bluesky', icon: SiBluesky, color: '#177ce7' },
  { domains: ['facebook.com', 'fb.com'], label: 'Facebook', icon: SiFacebook, color: '#1877f2' },
  { domains: ['pinterest.com'], label: 'Pinterest', icon: SiPinterest, color: '#bd081c' },
  { domains: ['threads.net'], label: 'Threads', icon: SiThreads, color: '#16191b' },
  { domains: ['steamcommunity.com', 'steampowered.com'], label: 'Steam', icon: SiSteam, color: '#173b58' },
  { domains: ['t.me', 'telegram.me'], label: 'Telegram', icon: SiTelegram, color: '#279bd4' },
  { domains: ['wa.me', 'whatsapp.com'], label: 'WhatsApp', icon: SiWhatsapp, color: '#1eaf69' },
];

export function normalizeSocialUrl(value) {
  const raw = value.trim();
  if (!raw || raw.length > 500) throw new Error('Use a link under 500 characters.');
  let parsed;
  try { parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); }
  catch { throw new Error('Enter a valid website link.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.') || parsed.username || parsed.password) {
    throw new Error('Enter a valid public website link.');
  }
  return parsed.href;
}

export function socialLinkInfo(value) {
  let hostname;
  try { hostname = new URL(value).hostname.toLowerCase().replace(/^www\./, ''); }
  catch { return { label: 'Website', icon: Globe2, color: '#0b6a6d' }; }
  return platforms.find((platform) => platform.domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`)))
    || { label: hostname, icon: Globe2, color: '#0b6a6d' };
}

export function SocialLink({ url, compact = false, bare = false }) {
  let safeUrl;
  try { safeUrl = normalizeSocialUrl(url); }
  catch { return null; }
  const info = socialLinkInfo(safeUrl);
  const Icon = info.icon;
  return <a href={safeUrl} target="_blank" rel="noopener noreferrer" title={info.label} aria-label={`Open ${info.label}`} className={bare ? 'group/link inline-flex items-center gap-2 text-base font-normal text-[#171717] transition-colors duration-150 hover:text-[var(--brand)]' : `inline-flex items-center justify-center gap-2 rounded-xl border border-[#dfe8e3] bg-white font-bold text-[#34423d] transition hover:border-[#a9c9bd] hover:bg-[#f5faf6] ${compact ? 'h-9 w-9' : 'min-h-10 px-3 text-xs'}`} style={bare ? { '--brand': info.color } : undefined}><Icon aria-hidden="true" className={bare ? 'h-6 w-6 shrink-0' : 'h-4 w-4 shrink-0'} style={bare ? undefined : { color: info.color }} />{!compact && <span className="max-w-[12rem] truncate">{info.label}</span>}{bare && !compact && <ArrowUpRight className="h-4 w-4" />}</a>;
}
