// Chromium accessibility tree via CDP Accessibility.getFullAXTree.
// This is the browser's accessibility tree, not a screen reader and not an ariaSnapshot.
import { nameContainsVisibleLabel } from './ax-name.mjs';

const INTERESTING = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'checkbox',
  'radio',
  'combobox',
  'slider',
  'switch',
  'menuitem',
  'heading',
  'tab',
  'spinbutton',
]);

export async function getFullAxTree(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Accessibility.enable').catch(() => {});
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  return { session, nodes: nodes || [] };
}

async function visibleOf(session, backendNodeId) {
  if (!backendNodeId) return null;
  try {
    const { object } = await session.send('DOM.resolveNode', { backendNodeId });
    if (!object?.objectId) return null;
    const { result } = await session.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      returnByValue: true,
      functionDeclaration: `function(){
        const hidden = (el) => {
          if (!el || el.nodeType !== 1) return false;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return true;
          const r = el.getBoundingClientRect();
          if (r.width <= 1 || r.height <= 1) return true;
          if (r.bottom < 0 || r.right < 0 || r.top < -40 || r.left < -40) return true;
          if (cs.clip && cs.clip !== 'auto' && /rect\\(0/.test(cs.clip)) return true;
          return false;
        };
        const visibleText = (el) => {
          let out = '';
          const walk = (n) => {
            if (n.nodeType === 3) { out += n.textContent; return; }
            if (n.nodeType !== 1 || hidden(n)) return;
            for (const c of n.childNodes) walk(c);
          };
          walk(el);
          return out.replace(/\\s+/g, ' ').trim();
        };
        const labelEl = this.labels && this.labels[0];
        const label = labelEl && !hidden(labelEl) ? visibleText(labelEl) : '';
        const text = visibleText(this) || (this.value || '');
        const cs = getComputedStyle(this);
        const r = this.getBoundingClientRect();
        return {
          tag: (this.tagName || '').toLowerCase(),
          visible: (label || text).replace(/\\s+/g, ' ').trim(),
          ariaLevel: this.getAttribute && this.getAttribute('aria-level'),
          hidden: this.getAttribute && this.getAttribute('aria-hidden'),
          shown: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !hidden(this),
        };
      }`,
    });
    return result?.value || null;
  } catch {
    return null;
  }
}

/** Diff the AX tree against visible text. Returns flag lines (no browser writes). */
export async function diffAxTree(page, { limit = 80 } = {}) {
  const { session, nodes } = await getFullAxTree(page);
  const flags = [];
  let seen = 0;
  try {
    for (const node of nodes) {
      const role = node.role?.value || '';
      if (!INTERESTING.has(role) || node.ignored) continue;
      if (seen++ >= limit) break;
      const name = node.name?.value || '';
      const dom = await visibleOf(session, node.backendDOMNodeId);
      if (!dom || !dom.shown) continue;
      const levelProp = (node.properties || []).find((p) => p.name === 'level');
      const axLevel = levelProp?.value?.value;
      if (role === 'heading' && dom.ariaLevel && axLevel && String(axLevel) !== String(dom.ariaLevel))
        flags.push({
          code: 'AX-LEVEL-MISMATCH',
          sc: '1.3.1',
          confidence: 'verified',
          detail: `heading visible aria-level=${dom.ariaLevel} ax-level=${axLevel} "${name.slice(0, 60)}"`,
        });
      if (dom.hidden === 'true' && role !== 'none')
        flags.push({
          code: 'ARIA-HIDDEN-FOCUSABLE',
          sc: '4.1.2',
          confidence: 'inferred',
          detail: `${role} is aria-hidden and exposed in the accessibility tree "${(dom.visible || name).slice(0, 60)}"`,
        });
      const check = nameContainsVisibleLabel(name, dom.visible);
      if (check.applicable && !check.pass)
        flags.push({
          code: 'NAME-NOT-LABEL',
          sc: '2.5.3',
          confidence: 'verified',
          detail: `${role} visible "${String(dom.visible).slice(0, 60)}" name "${name.slice(0, 60)}"`,
        });
      else if (
        ['button', 'link', 'textbox', 'searchbox', 'checkbox', 'combobox'].includes(role) &&
        !name.trim() &&
        !String(dom.visible || '').trim()
      )
        flags.push({
          code: 'UNNAMED-AX',
          sc: '4.1.2',
          confidence: 'inferred',
          detail: `${role} has no accessible name`,
        });
    }
  } finally {
    await session.detach().catch(() => {});
  }
  return flags;
}

/** Short accessibility-tree excerpt for the first form. Not a screen reader transcript. */
export async function formAxExcerpt(page) {
  try {
    const { session, nodes } = await getFullAxTree(page);
    const lines = [];
    try {
      for (const node of nodes) {
        const role = node.role?.value || '';
        if (!['textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'button', 'spinbutton'].includes(role)) continue;
        if (lines.length >= 12) break;
        const name = (node.name?.value || '').replace(/\s+/g, ' ').slice(0, 80);
        lines.push(`${role}\t"${name}"`);
      }
    } finally {
      await session.detach().catch(() => {});
    }
    return lines.length ? 'accessibilityTree(form controls, CDP, not a screen reader):\n' + lines.join('\n') : '';
  } catch (e) {
    return 'accessibilityTree unavailable: ' + String(e.message || e).split('\n')[0];
  }
}
