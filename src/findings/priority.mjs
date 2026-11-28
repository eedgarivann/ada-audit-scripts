// Litigation-priority tags for the barrier types public sources cite most often.
// This is a triage aid for site owners (fix these first). It is not legal advice and not a prediction.
// Sources (checked 2026-11-28): U.S. DOJ web guidance, WebAIM Million 2026, and the barrier list in the
// improvement plan section 5. Vendor lawsuit rankings were not copied into report text.

const HIGH = new Set([
  'alt-text',
  'form-label',
  'keyboard-access',
  'keyboard-trap',
  'focus-visible',
  'focus-obscured',
  'contrast',
  'non-text-contrast',
  'accessible-name',
  'label-in-name',
  'page-title',
  'headings-labels',
  'skip-link',
  'name-role-value',
  'error-handling',
  'link-purpose',
  'page-language',
]);
const MEDIUM = new Set([
  'reading-order',
  'context-change',
  'autocomplete',
  'required-cue',
  'menu-dialog',
  'focus-management',
  'consistency',
  'link-colour',
  'target-size',
  'time-limit',
  'status-messages',
  'paste-blocked',
]);

/** @returns {'high'|'medium'|'low'} */
export function litigationPriority(concept) {
  if (HIGH.has(concept)) return 'high';
  if (MEDIUM.has(concept)) return 'medium';
  return 'low';
}

export const PRIORITY_LABEL = {
  high: 'Often cited',
  medium: 'Cited in some complaints',
  low: 'Less often the lead item',
};
