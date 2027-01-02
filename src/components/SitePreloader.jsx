import { useEffect, useState } from 'react';

export default function SitePreloader({ onComplete, minimumDuration = 900 }) {
  const [leaving, setLeaving] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    let active = true;
    if (!document.fonts) {
      setFontsReady(true);
      return undefined;
    }
    Promise.all([
      document.fonts.load('400 72px "The Chello"', 'AXOLOTL.'),
      document.fonts.load('700 11px "Malevice Inkbleed"', 'Loading the jam'),
    ]).then(() => { if (active) setFontsReady(true); }).catch(() => { if (active) setFontsReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const startedAt = performance.now();
    let finished = false;
    let leaveTimer;
    let completeTimer;
    const finish = () => {
      if (finished) return;
      finished = true;
      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, minimumDuration - elapsed);

      leaveTimer = window.setTimeout(() => {
        setLeaving(true);
        completeTimer = window.setTimeout(onComplete, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 20 : 620);
      }, remaining);
    };

    if (document.readyState === 'complete') finish();
    else window.addEventListener('load', finish, { once: true });

    const fallback = window.setTimeout(finish, 3500);
    return () => {
      window.removeEventListener('load', finish);
      window.clearTimeout(fallback);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(completeTimer);
    };
  }, [minimumDuration, onComplete]);

  return (
    <div className={`site-preloader ${leaving ? 'site-preloader--leaving' : ''}`} style={{ '--loading-duration': `${minimumDuration}ms` }} role="status" aria-live="polite" aria-label="Loading Axolotl">
      <div className={`site-preloader__content ${fontsReady ? 'site-preloader__content--ready' : ''}`}>
        <span className="site-preloader__wordmark">AXOLOTL<span className="site-preloader__dot">.</span></span>
        <div className="site-preloader__track"><span className="site-preloader__fill" /></div>
        <span className="site-preloader__label">Loading the jam</span>
      </div>
    </div>
  );
}
