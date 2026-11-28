// Accessible name vs visible label (WCAG 2.5.3). Pure string checks.
// The accessible name must contain the visible label text. Extra words in the name are fine.
// Visually hidden text, punctuation and case are normalised. Strings shorter than 2 letters are not a label.

export function normalizeLabel(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @returns {{applicable:boolean, pass:boolean, reason?:string}}
 * Not applicable when there is no visible label (icon-only controls are a name check, not 2.5.3).
 */
export function nameContainsVisibleLabel(name, visible) {
  const v = normalizeLabel(visible);
  const n = normalizeLabel(name);
  if (v.length < 2) return { applicable: false, pass: true, reason: 'no visible label' };
  if (!n) return { applicable: true, pass: false, reason: 'control has visible text and no accessible name' };
  const pass = n.includes(v);
  return {
    applicable: true,
    pass,
    reason: pass ? 'name contains the visible label' : 'accessible name does not contain the visible label',
  };
}
