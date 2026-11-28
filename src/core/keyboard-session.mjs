// Decisions for a keyboard journey, given what the page reported. The browser tool records stops; this module decides flags.
// Read-only: submit controls are never activated.

const SUBMIT_TYPES = new Set(['submit', 'image']);

/** Keys a human would press to operate this control. Submit controls return none (never submit, log in or purchase). */
export function keysForControl({ tag = '', role = '', type = '', submits = false } = {}) {
  const t = String(tag || '').toLowerCase();
  const r = String(role || '').toLowerCase();
  const ty = String(type || '').toLowerCase();
  if (submits || SUBMIT_TYPES.has(ty)) return [];
  if (t === 'textarea' || (t === 'input' && !['checkbox', 'radio', 'button', 'submit', 'image', 'reset'].includes(ty))) return [];
  if (t === 'select' || r === 'combobox' || r === 'listbox') return ['ArrowDown', 'Escape'];
  if (ty === 'checkbox' || r === 'checkbox' || r === 'switch') return ['Space'];
  if (ty === 'radio' || r === 'radio') return ['ArrowDown'];
  if (r === 'tab') return ['ArrowRight'];
  if (r === 'slider') return ['ArrowRight'];
  if (r === 'menuitem' || r === 'menuitemcheckbox' || r === 'menuitemradio') return ['ArrowDown', 'Escape'];
  if (t === 'summary') return ['Enter'];
  if (t === 'a' || r === 'link') return ['Enter'];
  if (t === 'button' || r === 'button' || (t === 'input' && ty === 'button')) return ['Enter', 'Space'];
  return [];
}

/** Three identical targets in a row, or a dialog that Tab, Shift+Tab and Esc cannot leave. */
export function trapVerdict(stops, { dialogTrapped = false } = {}) {
  let run = 1;
  for (let i = 1; i < stops.length; i++) {
    run = stops[i].target && stops[i].target === stops[i - 1].target ? run + 1 : 1;
    if (run >= 3) return { trap: true, reason: 'same target three times in a row' };
  }
  if (dialogTrapped) return { trap: true, reason: 'focus stayed inside a dialog after Tab, Shift+Tab and Esc' };
  return { trap: false, reason: '' };
}

/** Scroll caused by focusing an element that was already fully in view. Small scroll-into-view moves are ignored. */
export function unexpectedScroll(stop) {
  if (!stop || !stop.wasInView) return false;
  const dy = Math.abs(stop.scrollDelta?.y || 0);
  const dx = Math.abs(stop.scrollDelta?.x || 0);
  return dy >= 80 || dx >= 80;
}
