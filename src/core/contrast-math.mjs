// WCAG 2.x contrast with alpha compositing, large-text thresholds, and pixel-sample summaries.
// Pure: no browser. Pixel tools feed it sampled background colours.

export function channelByte(c) {
  const x = Number(c) / 255;
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}
export function relativeLuminance([r, g, b]) {
  return 0.2126 * channelByte(r) + 0.7152 * channelByte(g) + 0.0722 * channelByte(b);
}
/** Composite a foreground RGBA pixel over an opaque background RGB. Alpha is 0–1 or 0–255. */
export function compositeOver(fg, bg) {
  let a = fg[3] ?? 1;
  if (a > 1) a /= 255;
  const out = [0, 1, 2].map((i) => Math.round(fg[i] * a + bg[i] * (1 - a)));
  return out;
}
export function contrastRatio(a, b) {
  if (!a || !b) return null;
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}
export function isLargeText(fontSizePx, fontWeight) {
  const size = Number(fontSizePx) || 0;
  const weight = Number(fontWeight) || 400;
  return size >= 24 || (size >= 18.5 && weight >= 700);
}
export function textThreshold(fontSizePx, fontWeight) {
  return isLargeText(fontSizePx, fontWeight) ? 3 : 4.5;
}

function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 100) / 100;
}

/**
 * Summarise contrast of one text colour against sampled background pixels.
 * `pixels` are [r,g,b] or [r,g,b,a]. Transparent samples are dropped.
 * Reports median and worst (minimum) separately so a single edge pixel is not the only verdict.
 */
export function summarizeTextContrast(textRgb, pixels, { fontSizePx = 16, fontWeight = 400, textAlpha = 1 } = {}) {
  const opaque = [];
  for (const p of pixels || []) {
    const a = p[3] ?? 255;
    if (a < 200) continue;
    opaque.push(p.slice(0, 3));
  }
  const threshold = textThreshold(fontSizePx, fontWeight);
  const fg = textAlpha < 1 && opaque.length ? null : textRgb;
  const ratios = opaque
    .map((bg) => contrastRatio(textAlpha < 1 ? compositeOver([...textRgb, textAlpha], bg) : fg, bg))
    .filter((n) => n != null);
  const worst = ratios.length ? Math.min(...ratios) : null;
  const med = median(ratios);
  return {
    samples: ratios.length,
    median: med,
    worst,
    threshold,
    largeText: isLargeText(fontSizePx, fontWeight),
    failsMedian: med != null && med < threshold,
    failsWorst: worst != null && worst < threshold,
  };
}

/** Contrast between two clusters of RGB pixels (component boundary vs adjacent colour). */
export function summarizeNonTextContrast(boundary, adjacent) {
  const avg = (px) => {
    const solid = (px || []).filter((p) => (p[3] ?? 255) >= 200);
    if (!solid.length) return null;
    const n = solid.length;
    return [0, 1, 2].map((i) => Math.round(solid.reduce((s, p) => s + p[i], 0) / n));
  };
  const a = avg(boundary),
    b = avg(adjacent);
  const ratio = a && b ? contrastRatio(a, b) : null;
  return { ratio, boundary: a, adjacent: b, fails: ratio != null && ratio < 3, samples: (boundary || []).length };
}
