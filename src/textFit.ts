/*
 * Font-scale neutralizer + responsive root sizing.
 *
 * Problem: Android WebView (and iOS) multiply CSS text/rem sizes by the device's
 * system "Font size / Display size" (accessibility) setting. Because this whole
 * UI is rem-based, a user who has that set to Large sees the app "oversized" —
 * and it varies per device/user, so it looks random.
 *
 * Fix: measure the effective font-scale in the browser and set the root
 * font-size to (intended / scale). The platform then multiplies it back by
 * `scale`, so the *used* root size equals what we intended — the layout looks
 * the same no matter the system font setting. When there is no scaling
 * (scale ~= 1, the common case) this is a harmless no-op.
 *
 * It also owns the responsive root size: min(4.44vw, 2.2vh) clamped to
 * [16px, 32px]. 16px is the floor so that the smallest text (text-sm) is never
 * below 14px, which is what people can still read in a shop or in sunlight.
 */

// Measure the system text scale by comparing an em-based width (affected by the
// font scale) with a px-based width (not affected).
function detectFontScale(): number {
  try {
    if (!document.body) return 1;
    // A px-based width is NOT affected by the system font scale.
    const px = document.createElement('div');
    px.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;top:-9999px;left:-9999px;width:10000px;height:0;';
    // An em-based width IS multiplied by the system font scale. We use a large
    // base font-size (100px) so the platform's minimum-font-size (~8px on
    // Android WebView) can't clamp it and corrupt the measurement.
    const em = document.createElement('div');
    em.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;top:-9999px;left:-9999px;width:100em;height:0;font-size:100px;';
    document.body.appendChild(px);
    document.body.appendChild(em);
    const pxW = px.getBoundingClientRect().width;   // 10000
    const emW = em.getBoundingClientRect().width;    // 100 * 100 * scale = 10000 * scale
    px.remove();
    em.remove();
    if (!pxW || !emW) return 1;
    const scale = emW / pxW;
    return isFinite(scale) && scale > 0 ? scale : 1;
  } catch {
    return 1;
  }
}

// The size we WANT the root to be, independent of any system scaling.
function intendedRootPx(): number {
  const vw = document.documentElement.clientWidth || window.innerWidth || 360;
  const vh = document.documentElement.clientHeight || window.innerHeight || 640;
  const fluid = Math.min(0.0444 * vw, 0.022 * vh); // min(4.44vw, 2.2vh)
  return Math.max(16, Math.min(fluid, 32)); // clamp(16px, fluid, 32px)
}

function applyRootSize(): void {
  let scale = detectFontScale();
  // Ignore tiny deviations so normal devices are untouched (no jitter).
  if (scale > 0.97 && scale < 1.03) scale = 1;
  const target = intendedRootPx() / scale;
  const safe = Math.max(9, Math.min(target, 34)); // hard safety bounds
  document.documentElement.style.fontSize = safe + 'px';
}

let raf = 0;
function schedule(): void {
  // The keyboard makes the window lower, but the screen is still the same size.
  if (document.activeElement instanceof HTMLInputElement) return;
  if (raf) cancelAnimationFrame(raf);
  raf = requestAnimationFrame(applyRootSize);
}

export function initTextFit(): void {
  applyRootSize();
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  // Re-check after fonts settle, in case metrics shift the measurement.
  if ((document as any).fonts?.ready?.then) {
    (document as any).fonts.ready.then(applyRootSize).catch(() => {});
  }
}
