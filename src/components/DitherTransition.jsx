import React, { useEffect, useRef } from 'react';

// Bayer 4×4 ordered-dither matrix (values 0–15)
const BAYER_4 = [
  [ 0,  8,  2, 10],
  [12,  4, 14,  6],
  [ 3, 11,  1,  9],
  [15,  7, 13,  5],
];

/**
 * DitherTransition
 * Canvas-based Bayer ordered-dither dissolve.
 *
 * Props
 *   fromColor  – colour of the pixels drawn           (default '#F9F7EB')
 *   height     – height of the transition strip (px)  (default 220)
 *   cellSize   – side length of each dither cell (px) (default 5)
 *   invert     – false → dense-at-top (light→transparent)
 *                true  → dense-at-bottom (transparent→light)
 */
const DitherTransition = ({
  fromColor = '#F9F7EB',
  height    = 220,
  cellSize  = 5,
  invert    = false,
}) => {
  const canvasRef = useRef(null);
  const wrapRef   = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap   = wrapRef.current;
    if (!canvas || !wrap) return;

    const draw = () => {
      const W = wrap.getBoundingClientRect().width || window.innerWidth;
      canvas.width  = W;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, height);

      for (let y = 0; y < height; y += cellSize) {
        for (let x = 0; x < W; x += cellSize) {
          // raw: 1 at top → 0 at bottom
          const raw = 1 - y / height;
          const t   = invert ? 1 - raw : raw;

          const bx        = Math.floor(x / cellSize) % 4;
          const by        = Math.floor(y / cellSize) % 4;
          const threshold = BAYER_4[by][bx] / 16;

          if (t > threshold) {
            ctx.fillStyle = fromColor;
            ctx.fillRect(x, y, cellSize, cellSize);
          }
        }
      }
    };

    // Defer until after the browser has painted so getBoundingClientRect is valid
    const raf = requestAnimationFrame(draw);

    const ro = new ResizeObserver(() => requestAnimationFrame(draw));
    ro.observe(wrap);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [fromColor, height, cellSize, invert]);

  return (
    <div ref={wrapRef} style={{ width: '100%', height, display: 'block' }}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ display: 'block', width: '100%', height: `${height}px` }}
      />
    </div>
  );
};

export default DitherTransition;
