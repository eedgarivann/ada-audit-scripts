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

const bodyStop = (s) => !s || s.body || s.target === 'body' || /^\(body\)/.test(s.target || '');

/**
 * 2.1.2: focus can be moved onto a component and cannot be moved away.
 * Repeating body is not a trap (nothing was entered). A full-page wrap is not a trap.
 * A short cycle that never reaches other tabbable controls is a trap (two buttons that
 * send focus to each other, for example).
 */
export function trapVerdict(stops, { dialogTrapped = false, tabbableCount = null } = {}) {
  const key = (s) => s.trapKey || s.target;
  let run = 0;
  let prev = null;
  for (const s of stops || []) {
    if (bodyStop(s)) {
      run = 0;
      prev = null;
      continue;
    }
    const k = key(s);
    run = k && k === prev ? run + 1 : 1;
    prev = k;
    // Repeating the only tab stop is the page wrapping, not a trap.
    if (run >= 3 && !(tabbableCount != null && tabbableCount <= 1)) return { trap: true, reason: 'same control three times in a row' };
  }
  if (dialogTrapped) return { trap: true, reason: 'focus stayed inside a dialog after Tab, Shift+Tab and Esc' };
  const real = (stops || []).filter((s) => !bodyStop(s) && key(s));
  if (tabbableCount && real.length >= 4) {
    const tail = real.slice(-8);
    const tailSet = new Set(tail.map(key));
    if (tail.length >= 4 && tailSet.size >= 1 && tailSet.size <= 6 && tailSet.size < tabbableCount && tail.length >= tailSet.size * 2)
      return {
        trap: true,
        reason: `focus cycled through ${tailSet.size} control(s) and never reached the other ${tabbableCount - tailSet.size} tabbable control(s)`,
      };
  }
  return { trap: false, reason: '' };
}

/**
 * Scroll that happens so the newly focused control can be seen is not a change of context.
 * `wasInView` must be the control's position before that scroll.
 */
export function unexpectedScroll(stop) {
  if (!stop || !stop.wasInView) return false;
  const dy = Math.abs(stop.scrollDelta?.y || 0);
  const dx = Math.abs(stop.scrollDelta?.x || 0);
  if (dx < 80 && dy < 80) return false;
  const vh = stop.viewportHeight;
  const vw = stop.viewportWidth;
  if (vh && vw) return dy >= vh * 0.5 || dx >= vw * 0.5;
  return true;
}
