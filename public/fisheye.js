/**
 * fisheye.js
 * ──────────────────────────────────────────────────────────────────────────
 * CRT-style barrel / fisheye curvature effect — purely additive overlay.
 * Does NOT modify any existing DOM element, CSS rule, or JS file.
 *
 * HOW IT WORKS
 *   1. Generates a radial displacement map on an offscreen <canvas>.
 *      R channel = horizontal offset from 128 (neutral).
 *      G channel = vertical   offset from 128 (neutral).
 *   2. Exports the canvas as a data URL → feeds <feImage> in an SVG filter.
 *   3. Applies that filter via `backdrop-filter: url(#fisheye-filter)` on a
 *      fixed, pointer-events-none overlay <div>.
 *   4. The ::after pseudo-element of that div renders the vignette and
 *      rounded corners via CSS custom properties.
 *
 * BROWSER SUPPORT
 *   backdrop-filter with SVG url() references:
 *     ✅ Chrome / Edge 76+
 *     ✅ Chrome Android
 *     ⚠️  Safari — supports backdrop-filter but NOT url() references;
 *                   distortion is silently disabled, vignette still works.
 *     ❌ Firefox — no backdrop-filter at all; both features silently disabled.
 *   The page is NEVER broken in unsupported browsers.
 *
 * POINTER-OFFSET CAVEAT
 *   The distortion is visual only. Click/tap targets near the edges appear
 *   slightly offset from their true hit-boxes. Keep `strength` ≤ 0.12 to
 *   minimise the gap. Set `remapPointer: true` to enable experimental
 *   coordinate remapping (see config).
 *
 * PUBLIC API (on window.fisheye)
 *   window.fisheye.enable()          — turn the effect on
 *   window.fisheye.disable()         — turn the effect off (overlay hidden)
 *   window.fisheye.setStrength(n)    — set barrel strength (0–1, default 0.08)
 *   window.fisheye.setConfig(obj)    — merge new config values
 * ──────────────────────────────────────────────────────────────────────────
 */

;(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════════════════
     CONFIG  ← tune everything here
     ══════════════════════════════════════════════════════════════════════ */
  const CONFIG = {
    /** Master switch. Set false to render nothing (pixel-identical to no script). */
    enabled: true,

    /**
     * Barrel distortion strength.
     * 0   = no distortion (flat).
     * 0.08 = ~8% edge compression (default, barely perceptible).
     * 0.20 = strong CRT curve (may disorient).
     */
    strength: 0.08,

    /**
     * Vignette darkness at the extreme edges (0 = off, 1 = fully black edges).
     * Controlled via --fisheye-vignette CSS custom property.
     */
    vignette: 0.25,

    /**
     * Rounded corner radius (px) of the CRT "screen" mask.
     * 0 = square corners. 24 = subtle round. Controlled via --fisheye-radius.
     */
    cornerRadius: 24,

    /**
     * Maximum long-side resolution of the displacement map canvas (px).
     * Lower = faster generation & less VRAM; upscaled by the GPU anyway.
     * Do not exceed 2048 unless you have a specific reason.
     */
    mapMaxPx: 1024,

    /**
     * Resize debounce delay in ms. Prevents thrashing during window drag.
     */
    debounceMs: 150,

    /**
     * EXPERIMENTAL — remap pointer coordinates through the inverse distortion
     * function so click targets match their visual positions near the edges.
     * Default OFF (false). Tradeoff: adds a capture-phase pointer listener
     * that calls document.elementFromPoint(); tiny CPU cost per click/tap.
     */
    remapPointer: false,

    /**
     * Viewport width threshold (px) below which the effect is fully suppressed.
     * 768 = tablets and above get the effect; phones do not.
     * Set to 0 to enable on all screen sizes.
     */
    mobileBreakpoint: 768,

    // ── Future optional features (all default OFF) ──────────────────────
    // scanlines: false,
    // glow: false,
    // noise: false,
    // flicker: false,
  };

  /* ══════════════════════════════════════════════════════════════════════
     FEATURE DETECTION
     ══════════════════════════════════════════════════════════════════════ */

  /**
   * Check if the browser supports backdrop-filter with SVG url() references.
   * This is distinct from plain backdrop-filter (blur) support.
   * We inject a temporary element, apply the property, and read it back.
   */
  function supportsBackdropFilterUrl() {
    // CSS.supports catches vendor-prefixed variants but may not cover url().
    // We fall back to a probe approach.
    const probe = document.createElement('div');
    probe.style.cssText = 'backdrop-filter:url(#x);-webkit-backdrop-filter:url(#x);';
    document.head.appendChild(probe);
    const computed = window.getComputedStyle(probe);
    const bf = computed.backdropFilter || computed.webkitBackdropFilter || '';
    document.head.removeChild(probe);
    return bf.includes('url');
  }

  const CAN_DISTORT = supportsBackdropFilterUrl();

  /* ══════════════════════════════════════════════════════════════════════
     REDUCED-MOTION / REDUCED-DATA CHECKS
     ══════════════════════════════════════════════════════════════════════ */
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // prefers-reduced-data is not widely supported yet; guard defensively.
  const prefersReducedData =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-data: reduce)').matches;

  // If the user prefers reduced motion or data, we still show the overlay
  // (vignette + corners) but skip the distortion map entirely.
  const ALLOW_DISTORTION = CAN_DISTORT && !prefersReducedMotion && !prefersReducedData;

  /* ══════════════════════════════════════════════════════════════════════
     DOM INJECTION
     All injected elements have clearly scoped IDs. Nothing pre-existing
     is wrapped, reparented, or modified.
     ══════════════════════════════════════════════════════════════════════ */

  // ── 1. Hidden SVG containing the filter ─────────────────────────────
  const svgNS = 'http://www.w3.org/2000/svg';

  const svgEl = document.createElementNS(svgNS, 'svg');
  svgEl.setAttribute('id', 'fisheye-svg');
  svgEl.setAttribute('xmlns', svgNS);
  svgEl.setAttribute('aria-hidden', 'true');
  // Hidden from layout; dimensions irrelevant (filter is referenced by id)
  svgEl.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';

  const filterEl = document.createElementNS(svgNS, 'filter');
  filterEl.setAttribute('id', 'fisheye-filter');
  filterEl.setAttribute('x', '0%');
  filterEl.setAttribute('y', '0%');
  filterEl.setAttribute('width', '100%');
  filterEl.setAttribute('height', '100%');
  filterEl.setAttribute('color-interpolation-filters', 'sRGB');

  // feImage: will hold the displacement map data URL
  const feImageEl = document.createElementNS(svgNS, 'feImage');
  feImageEl.setAttribute('id', 'fisheye-feimage');
  feImageEl.setAttribute('result', 'displacementMap');
  // preserveAspectRatio="none" so the map always covers the full filter region
  feImageEl.setAttribute('preserveAspectRatio', 'none');

  // feDisplacementMap: reads R→X, G→Y displacement
  const feDispEl = document.createElementNS(svgNS, 'feDisplacementMap');
  feDispEl.setAttribute('in', 'SourceGraphic');
  feDispEl.setAttribute('in2', 'displacementMap');
  feDispEl.setAttribute('xChannelSelector', 'R');
  feDispEl.setAttribute('yChannelSelector', 'G');
  // scale is set dynamically from CONFIG.strength × viewport diagonal
  feDispEl.setAttribute('id', 'fisheye-fedisp');

  filterEl.appendChild(feImageEl);
  filterEl.appendChild(feDispEl);
  svgEl.appendChild(filterEl);

  // Insert SVG at the very start of <body> so it's available immediately.
  document.body.insertBefore(svgEl, document.body.firstChild);

  // ── 2. Overlay <div> ─────────────────────────────────────────────────
  const overlay = document.createElement('div');
  overlay.id = 'fisheye-overlay';
  // CSS from fisheye.css handles position/pointer-events/z-index.
  document.body.appendChild(overlay);

  /* ══════════════════════════════════════════════════════════════════════
     DISPLACEMENT MAP GENERATION
     ══════════════════════════════════════════════════════════════════════ */

  let lastDataUrl = null; // cache to avoid redundant re-paints

  /**
   * Generate a radial barrel-distortion displacement map.
   *
   * For each pixel (px, py) in the map:
   *   - Normalise to [-1, 1] range centered on 0.
   *   - Compute radial distance r from center.
   *   - Apply barrel formula: r' = r * (1 + k * r²)  where k = strength.
   *   - The offset needed to MOVE the sampled source pixel to appear at (px,py)
   *     is (r' - r) * direction, encoded as 8-bit channel (128 = neutral).
   *
   * @param {number} vw  Viewport width  (px)
   * @param {number} vh  Viewport height (px)
   * @param {number} strength  Barrel coefficient (positive = barrel, negative = pincushion)
   * @returns {string}  PNG data URL
   */
  function generateDisplacementMap(vw, vh, strength) {
    const maxPx = CONFIG.mapMaxPx;
    // Scale down while preserving aspect ratio
    const scale = Math.min(1, maxPx / Math.max(vw, vh));
    const mw = Math.max(1, Math.round(vw * scale));
    const mh = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement('canvas');
    canvas.width  = mw;
    canvas.height = mh;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });

    const imageData = ctx.createImageData(mw, mh);
    const data = imageData.data;

    const cx = mw / 2;
    const cy = mh / 2;
    // Normalise by the half-diagonal so corners reach r ≈ 1
    const maxR = Math.sqrt(cx * cx + cy * cy);

    // The feDisplacementMap scale attribute controls the WORLD-space pixel shift.
    // Our map encodes NORMALISED offsets; the actual pixel amount is set via `scale`.
    // We encode the fractional offset per unit of the map's own dimension.
    // 128 = no displacement; 0 = full negative; 255 = full positive.

    let idx = 0;
    for (let py = 0; py < mh; py++) {
      for (let px = 0; px < mw; px++) {
        // Normalised coords in [-1, 1]
        const nx = (px - cx) / maxR;
        const ny = (py - cy) / maxR;
        const r  = Math.sqrt(nx * nx + ny * ny);

        // Barrel: sample point that SHOULD appear at (px,py)
        // r_src = r / (1 + k * r²)  →  invert the forward mapping
        const rDist = r > 0 ? r / (1 + strength * r * r) : 0;
        const ratio = r > 0 ? rDist / r : 1;

        // Offset vector in normalised space
        const ox = nx * (ratio - 1); // negative → pull toward center
        const oy = ny * (ratio - 1);

        // Encode: 128 = neutral; scale to ±127
        // We want the map in [-1,1] normalised range → 8-bit
        // The offset is already small; clamp to ±1 for safety.
        const encodeX = Math.round(128 + ox * 127);
        const encodeY = Math.round(128 + oy * 127);

        data[idx    ] = Math.max(0, Math.min(255, encodeX)); // R → X
        data[idx + 1] = Math.max(0, Math.min(255, encodeY)); // G → Y
        data[idx + 2] = 128; // B unused (neutral)
        data[idx + 3] = 255; // A fully opaque
        idx += 4;
      }
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  }

  /* ══════════════════════════════════════════════════════════════════════
     APPLY EFFECT
     ══════════════════════════════════════════════════════════════════════ */

  /**
   * (Re)build the displacement map and push it into the SVG filter.
   * Called on init and on viewport resize.
   */
  function applyEffect() {
    if (!CONFIG.enabled) {
      overlay.style.display = 'none';
      return;
    }

    // ── Mobile suppression ─────────────────────────────────────────────
    // Below CONFIG.mobileBreakpoint px width, hide the entire overlay.
    // Touch devices get no CRT effect — saves GPU, avoids layout side-effects.
    const isMobile = CONFIG.mobileBreakpoint > 0 &&
                     window.innerWidth < CONFIG.mobileBreakpoint;
    if (isMobile) {
      overlay.style.display = 'none';
      return;
    }

    overlay.style.display = '';

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // ── Update CSS custom properties for vignette / corners ─────────────
    overlay.style.setProperty('--fisheye-vignette', CONFIG.vignette.toFixed(3));
    overlay.style.setProperty('--fisheye-radius', CONFIG.cornerRadius + 'px');

    // ── Apply backdrop-filter (distortion) if supported ─────────────────
    if (ALLOW_DISTORTION && CONFIG.strength > 0) {
      const diagonal = Math.sqrt(vw * vw + vh * vh);

      // The feDisplacementMap `scale` is in source pixels.
      // Our map encodes offset as a fraction of maxR (half-diagonal of the map).
      // scale = strength_in_pixels = fraction_per_unit * diagonal
      // We tuned: CONFIG.strength=0.08 → ~8% diagonal shift at edge.
      // Adjusted scale: multiplied by 2 because our encoding uses ±127 (not ±255).
      const dispScale = CONFIG.strength * diagonal * 2;
      feDispEl.setAttribute('scale', dispScale.toFixed(2));

      const dataUrl = generateDisplacementMap(vw, vh, CONFIG.strength);
      lastDataUrl = dataUrl;

      // Set the href on feImage. Use setAttributeNS for compatibility.
      feImageEl.setAttributeNS('http://www.w3.org/1999/xlink', 'href', dataUrl);
      feImageEl.setAttribute('href', dataUrl); // modern

      // Apply backdrop-filter to the overlay
      const filterVal = 'url(#fisheye-filter)';
      overlay.style.backdropFilter = filterVal;
      overlay.style.webkitBackdropFilter = filterVal;
    } else {
      // Unsupported or zero strength: clear distortion, keep vignette
      overlay.style.backdropFilter = '';
      overlay.style.webkitBackdropFilter = '';
    }
  }

  /* ══════════════════════════════════════════════════════════════════════
     RESIZE HANDLING  (debounced, never on scroll)
     ══════════════════════════════════════════════════════════════════════ */

  let resizeTimer = null;
  let lastDpr = window.devicePixelRatio;

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyEffect, CONFIG.debounceMs);
  }

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });

  // devicePixelRatio change (e.g. moving between monitors)
  function watchDpr() {
    const mql = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mql.addEventListener('change', function handler() {
      mql.removeEventListener('change', handler);
      applyEffect();
      watchDpr(); // re-arm
    }, { once: true });
  }
  watchDpr();

  /* ══════════════════════════════════════════════════════════════════════
     OPTIONAL: POINTER REMAPPING
     Listens in the capture phase; when remapPointer is enabled, it
     translates the visual click position back through the inverse
     distortion and re-dispatches to the correct DOM element.
     ══════════════════════════════════════════════════════════════════════ */

  /**
   * Given a visual (distorted) coordinate, return the logical (undistorted)
   * coordinate where the actual DOM element lives.
   *
   * The forward barrel map: r' = r * (1 + k*r²)
   * The inverse (what we want): r = r' / (1 + k*r²) — solved iteratively.
   */
  function remapCoord(x, y) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cx = vw / 2;
    const cy = vh / 2;
    const maxR = Math.sqrt(cx * cx + cy * cy);

    const nx = (x - cx) / maxR;
    const ny = (y - cy) / maxR;
    const rVis = Math.sqrt(nx * nx + ny * ny);

    if (rVis === 0) return { x, y };

    // Newton–Raphson to invert r' = r*(1+k*r²) → find r given r'=rVis
    const k = CONFIG.strength;
    let r = rVis;
    for (let i = 0; i < 8; i++) {
      r = rVis / (1 + k * r * r);
    }

    const ratio = r / rVis;
    return {
      x: cx + nx * ratio * maxR,
      y: cy + ny * ratio * maxR,
    };
  }

  let pointerListenerActive = false;

  function enablePointerRemap() {
    if (pointerListenerActive) return;
    pointerListenerActive = true;
    document.addEventListener('click', pointerCaptureHandler, { capture: true });
    document.addEventListener('pointerdown', pointerCaptureHandler, { capture: true });
  }

  function disablePointerRemap() {
    document.removeEventListener('click', pointerCaptureHandler, { capture: true });
    document.removeEventListener('pointerdown', pointerCaptureHandler, { capture: true });
    pointerListenerActive = false;
  }

  function pointerCaptureHandler(e) {
    if (!CONFIG.enabled || !CONFIG.remapPointer) return;
    // Already remapped (to avoid infinite loop)
    if (e._fisheyeRemapped) return;

    const mapped = remapCoord(e.clientX, e.clientY);
    const trueTarget = document.elementFromPoint(mapped.x, mapped.y);

    if (trueTarget && trueTarget !== e.target) {
      e.stopImmediatePropagation();
      const cloned = new e.constructor(e.type, Object.assign({}, e, {
        clientX: mapped.x,
        clientY: mapped.y,
        bubbles: true,
        cancelable: true,
      }));
      cloned._fisheyeRemapped = true;
      trueTarget.dispatchEvent(cloned);
    }
  }

  if (CONFIG.remapPointer) {
    enablePointerRemap();
  }

  /* ══════════════════════════════════════════════════════════════════════
     PUBLIC API  (window.fisheye)
     ══════════════════════════════════════════════════════════════════════ */
  window.fisheye = {
    /** Enable the effect (if disabled). */
    enable() {
      CONFIG.enabled = true;
      applyEffect();
    },

    /** Disable the effect. The page renders pixel-identically to no-script. */
    disable() {
      CONFIG.enabled = false;
      applyEffect(); // will set display:none on overlay
    },

    /**
     * Set barrel distortion strength.
     * @param {number} n  0 = flat, 0.08 = default, 0.2 = strong CRT curve.
     */
    setStrength(n) {
      CONFIG.strength = Math.max(0, Math.min(1, n));
      applyEffect();
    },

    /**
     * Merge arbitrary config values and re-apply.
     * @param {Partial<typeof CONFIG>} obj
     */
    setConfig(obj) {
      Object.assign(CONFIG, obj);
      if (CONFIG.remapPointer) {
        enablePointerRemap();
      } else {
        disablePointerRemap();
      }
      applyEffect();
    },

    /** Read-only snapshot of current config. */
    get config() {
      return Object.assign({}, CONFIG);
    },
  };

  /* ══════════════════════════════════════════════════════════════════════
     INIT
     ══════════════════════════════════════════════════════════════════════ */

  // Wait for DOM to be fully painted before first render so
  // getBoundingClientRect and innerWidth/Height are correct.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyEffect, { once: true });
  } else {
    // Already interactive (script is deferred)
    applyEffect();
  }

})();
