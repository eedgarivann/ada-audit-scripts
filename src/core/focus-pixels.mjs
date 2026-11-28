// Pixel diff for focus-visible (2.4.7) and a grid verdict for focus-not-obscured (2.4.11).
// A failure is reported only when the pixel diff and the computed style agree there is no indicator,
// which is the "verified" case. A single method stays inferred and is not, by itself, a failure here
// when the other method saw an indicator (that disagreement is not promoted).

export function pixelDiff(a, b, { channelDelta = 28 } = {}) {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return { changed: 0, total: 0, ratio: 0, comparable: false };
  const n = a.width * a.height;
  let changed = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (
      Math.abs(a.data[o] - b.data[o]) > channelDelta ||
      Math.abs(a.data[o + 1] - b.data[o + 1]) > channelDelta ||
      Math.abs(a.data[o + 2] - b.data[o + 2]) > channelDelta
    )
      changed++;
  }
  return { changed, total: n, ratio: n ? changed / n : 0, comparable: true };
}

export function styleShowsIndicator(ring) {
  const s = String(ring || 'NONE');
  return s !== 'NONE' && !/^outline 0/.test(s);
}

/**
 * @param {{changed:number,total:number,comparable:boolean}} diff
 * @param {string} ring  DESCRIBE_FOCUS ring string
 */
export function focusVisibleVerdict(diff, ring) {
  const pixels = diff.comparable && (diff.changed >= 12 || diff.ratio >= 0.008);
  const style = styleShowsIndicator(ring);
  if (pixels || style) return { fail: false, confidence: pixels && style ? 'verified' : 'inferred', pixels, style };
  if (!diff.comparable)
    return { fail: false, confidence: 'inferred', pixels: false, style: false, reason: 'could not compare screenshots' };
  return { fail: true, confidence: 'verified', pixels: false, style: false, reason: 'no pixel change and no computed outline or shadow' };
}

/** obscured fraction from a hit grid. >= 0.99 is fully covered (2.4.11). Partial is recorded, not an AA failure. */
export function obscuredVerdict(hits, covered) {
  const n = Number(hits) || 0;
  if (n < 4) return { fraction: 0, fail: false, partial: false };
  const fraction = covered / n;
  return { fraction: Math.round(fraction * 100) / 100, fail: fraction >= 0.99, partial: fraction >= 0.4 && fraction < 0.99 };
}
