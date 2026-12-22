import { useState } from 'react';
import { beginOAuth } from '../lib/auth';
import google from '../assets/auth/google.png';

const providers = [
  { id: 'google', label: 'Google', icon: google },
];

export default function AuthSocialOptions({ disabled = false }) {
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');

  const start = async (provider) => {
    setError('');
    setPending(provider);
    const result = await beginOAuth(provider);
    if (result.error) {
      setError(result.error);
      setPending('');
    }
  };

  return (
    <div className="auth-social mt-4">
      <div className="auth-social-divider flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[.14em] text-[#171a1d]/38">
        <span className="h-px flex-1 bg-[#171a1d]/10" />
        Or continue with
        <span className="h-px flex-1 bg-[#171a1d]/10" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2.5">
        {providers.map((provider) => (
          <button
            key={provider.id}
            type="button"
            disabled={disabled || Boolean(pending)}
            onClick={() => start(provider.id)}
            className="auth-social-button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#171a1d]/12 bg-white px-3 text-xs font-bold text-[#171a1d] transition hover:border-[#0b807b]/45 hover:bg-[#eff7f4] hover:text-[#0b807b] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <img src={provider.icon} alt="" width="18" height="18" className="shrink-0 object-contain" />
            {pending === provider.id ? 'Opening…' : provider.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl border border-[#a8494b]/20 bg-[#fff0ef] px-3 py-2 text-center text-[11px] leading-5 text-[#8d373b]">{error}</p>}
    </div>
  );
}
