import { useEffect, useRef, useState } from 'react';

export default function SitePreloader({ onComplete, minimumDuration = 900 }) {
  const [leaving, setLeaving] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    const startedAt = performance.now();
    const finish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, minimumDuration - elapsed);

      window.setTimeout(() => {
        setLeaving(true);
        window.setTimeout(onComplete, 280);
      }, remaining);
    };

    if (document.readyState === 'complete') finish();
    else window.addEventListener('load', finish, { once: true });

    const fallback = window.setTimeout(finish, 3500);
    return () => {
      window.removeEventListener('load', finish);
      window.clearTimeout(fallback);
    };
  }, [minimumDuration, onComplete]);

  return (
    <div className={`site-preloader ${leaving ? 'site-preloader--leaving' : ''}`} role="status" aria-live="polite" aria-label="Loading Axolotl">
      <img
        src="/assets/axolotl-gaming-loader.gif"
        alt=""
        className="site-preloader__mascot"
        onError={(event) => { event.currentTarget.src = '/assets/axolotl-gaming-loader-fallback.png'; }}
      />
      <span className="site-preloader__label">Loading</span>
    </div>
  );
}
