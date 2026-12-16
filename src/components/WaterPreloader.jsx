import React, { useEffect, useRef, useState } from 'react';

const WaterPreloader = ({ onComplete }) => {
  const [leaving, setLeaving] = useState(false);
  const completed = useRef(false);

  useEffect(() => {
    const startedAt = performance.now();
    const minimumDisplay = 1150;
    const finish = () => {
      if (completed.current) return;
      completed.current = true;
      const remaining = Math.max(0, minimumDisplay - (performance.now() - startedAt));
      window.setTimeout(() => {
        setLeaving(true);
        window.setTimeout(onComplete, 620);
      }, remaining);
    };

    if (document.readyState === 'complete') finish();
    else window.addEventListener('load', finish, { once: true });
    const failsafe = window.setTimeout(finish, 4500);

    return () => {
      window.removeEventListener('load', finish);
      window.clearTimeout(failsafe);
    };
  }, [onComplete]);

  return (
    <div
      className={`water-preloader ${leaving ? 'water-preloader--leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Axolotl"
    >
      <div className="water-preloader__grain" />
      <div className="water-preloader__bubble water-preloader__bubble--one" />
      <div className="water-preloader__bubble water-preloader__bubble--two" />
      <div className="water-preloader__bubble water-preloader__bubble--three" />

      <div className="water-preloader__scene">
        <svg className="water-preloader__vortex" viewBox="0 0 300 300" aria-hidden="true">
          <defs>
            <linearGradient id="waterBlue" x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#d6fbff" />
              <stop offset=".28" stopColor="#49d9ff" />
              <stop offset=".72" stopColor="#1687ef" />
              <stop offset="1" stopColor="#0751b9" />
            </linearGradient>
            <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <g className="water-preloader__spin water-preloader__spin--outer" fill="none" stroke="url(#waterBlue)" strokeLinecap="round">
            <path d="M38 151C42 92 91 48 151 43c49-4 92 18 110 52 18 34-5 67-40 77-42 12-82-5-100-28-15-20-10-43 11-56" strokeWidth="18" />
            <path d="M52 203c27 37 79 56 128 43 43-11 73-46 71-82" strokeWidth="12" opacity=".86" />
          </g>
          <g className="water-preloader__spin water-preloader__spin--inner" fill="none" stroke="url(#waterBlue)" strokeLinecap="round" filter="url(#softGlow)">
            <path d="M79 126c20-42 77-58 115-31 30 21 34 62 8 88-22 22-58 23-80 5-20-17-21-43-4-58 15-14 38-12 48 2" strokeWidth="13" />
            <path d="M94 196c-15-19-19-47-5-72" strokeWidth="8" opacity=".75" />
          </g>
          <circle cx="151" cy="150" r="20" fill="#071d4b" />
          <ellipse className="water-preloader__shine" cx="133" cy="78" rx="20" ry="7" fill="#efffff" transform="rotate(-29 133 78)" />
          <ellipse className="water-preloader__shine" cx="219" cy="122" rx="13" ry="4" fill="#efffff" transform="rotate(-35 219 122)" />
          <ellipse className="water-preloader__shine" cx="100" cy="205" rx="11" ry="4" fill="#bff8ff" transform="rotate(-34 100 205)" />
        </svg>
        <div className="water-preloader__mascot" aria-hidden="true">
          <span className="water-preloader__gill water-preloader__gill--left" />
          <span className="water-preloader__gill water-preloader__gill--right" />
          <span className="water-preloader__eye water-preloader__eye--left" />
          <span className="water-preloader__eye water-preloader__eye--right" />
          <span className="water-preloader__smile" />
        </div>
      </div>

      <div className="water-preloader__copy">
        <p className="water-preloader__wordmark">AXOLOTL</p>
        <p className="water-preloader__message">making a splash<span>.</span><span>.</span><span>.</span></p>
      </div>
    </div>
  );
};

export default WaterPreloader;
