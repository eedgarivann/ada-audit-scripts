// keyboard-journey: Tab, Shift+Tab, Enter, Space, Esc and arrows. Per-stop focus target and scroll delta.
// Pixel focus-visible (2.4.7), focus-not-obscured (2.4.11), traps (2.1.2), resize while focused.
// Read-only: submit controls are never activated; navigations are aborted and logged.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readUrls, safePage, open, outDir, slug, sleep, header, DESCRIBE_FOCUS, guardNavigation } from '../core/lib.mjs';
import { decodePng } from '../core/png.mjs';
import { keysForControl, trapVerdict, unexpectedScroll } from '../core/keyboard-session.mjs';
import { pixelDiff, focusVisibleVerdict, obscuredVerdict } from '../core/focus-pixels.mjs';

const args = parseArgs();
const urls = readUrls(args);
if (!urls.length) {
  console.error('usage: node keyboard-journey.mjs --urls ... [--width 1280] [--max 25]');
  process.exit(1);
}
const width = Number(args.width || 1280);
const max = Number(args.max || 25);
const dir = outDir(args, 'keyboard-journey');

async function clipShot(page, rect) {
  if (!rect || rect.w < 2 || rect.h < 2) return null;
  const clip = {
    x: Math.max(0, Math.floor(rect.x - 8)),
    y: Math.max(0, Math.floor(rect.y - 8)),
    width: Math.max(2, Math.min(Math.ceil(rect.w + 16), 360)),
    height: Math.max(2, Math.min(Math.ceil(rect.h + 16), 160)),
  };
  try {
    return decodePng(await page.screenshot({ clip, type: 'png' }));
  } catch {
    return null;
  }
}

for (const url of urls) {
  const height = width < 800 ? 844 : 900;
  const { browser, page } = await safePage(args, { width, height });
  const guard = await guardNavigation(page);
  await open(page, url, { strategy: 'settle' });
  guard.arm();
  const lines = [header('keyboard-journey', `${url} width=${width} method=keyboard-session`)];
  const stops = [];
  const tabbableCount = await page.evaluate(
    () =>
      [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter(
        (e) => !e.disabled && (e.offsetWidth || e.offsetHeight || e.getClientRects().length),
      ).length,
  );
  let dialogTrapped = false;
  let resized = false;
  const viewport = { width, height };
  for (let i = 1; i <= max; i++) {
    const beforeScroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    await page.keyboard.press('Tab');
    await sleep(180);
    const f = await page.evaluate(DESCRIBE_FOCUS);
    const afterScroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    const scrollDelta = { x: Math.round(afterScroll.x - beforeScroll.x), y: Math.round(afterScroll.y - beforeScroll.y) };
    if (f.none) {
      lines.push(`${i}\t(body)\tscroll=${scrollDelta.x},${scrollDelta.y}`);
      stops.push({ target: 'body', scrollDelta, wasInView: false });
      continue;
    }
    const target = `${f.tag || f.role}${f.id ? '#' + f.id : ''} "${f.name}" @${f.rect.x},${f.rect.y}`;
    const trapKey = `${f.tag || f.role}${f.id ? '#' + f.id : ''} "${f.name}"`;
    const beforeTop = f.rect.y + scrollDelta.y;
    const beforeLeft = f.rect.x + scrollDelta.x;
    const wasInView = beforeTop >= 0 && beforeLeft >= 0 && beforeTop + f.rect.h <= height && beforeLeft + f.rect.w <= width;
    const stop = { target, trapKey, scrollDelta, wasInView, viewportHeight: height, viewportWidth: width, rect: f.rect, ring: f.ring };
    stops.push(stop);
    if (unexpectedScroll(stop))
      lines.push(
        `FLAG\tFOCUS-SCROLL\t${target}\tdelta=${scrollDelta.x},${scrollDelta.y} while already in view (3.2.1) method=keyboard-session confidence=inferred`,
      );

    const grid = await page.evaluate((rect) => {
      const el = document.activeElement;
      let hits = 0,
        covered = 0;
      if (!el || el === document.body) return { hits: 0, covered: 0 };
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const x = rect.x + (rect.w * (c + 0.5)) / 3;
          const y = rect.y + (rect.h * (r + 0.5)) / 3;
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
          hits++;
          const top = document.elementsFromPoint(x, y)[0];
          if (!top || top === el || el.contains(top) || top.contains(el)) continue;
          const cs = getComputedStyle(top);
          const sticky = cs.position === 'fixed' || cs.position === 'sticky';
          const painted = !/rgba\(0,\s*0,\s*0,\s*0\)|transparent/.test(cs.backgroundColor) || !!top.innerText?.trim();
          if (sticky || painted) covered++;
        }
      }
      return { hits, covered };
    }, f.rect);
    const readCue = () =>
      page.evaluate(() => {
        const el = window.__adaFocus && window.__adaFocus.isConnected ? window.__adaFocus : document.activeElement;
        if (!el || el === document.body) return '';
        const cs = getComputedStyle(el);
        return [cs.outlineStyle, cs.outlineWidth, cs.boxShadow, cs.backgroundColor, cs.borderTopWidth, cs.borderTopColor, cs.color].join(
          '|',
        );
      });
    await page.evaluate(() => {
      const el = document.activeElement;
      if (el && el !== document.body) window.__adaFocus = el;
    });
    const focusCue = await readCue();
    const focusedShot = await clipShot(page, f.rect);
    await page.evaluate(() => {
      if (window.__adaFocus && window.__adaFocus.isConnected) window.__adaFocus.blur();
    });
    await sleep(40);
    const blurredCue = await readCue();
    const blurredShot = await clipShot(page, f.rect);
    await page.evaluate(() => {
      if (window.__adaFocus && window.__adaFocus.isConnected) window.__adaFocus.focus();
    });
    await sleep(30);
    const ring = focusCue && blurredCue && focusCue !== blurredCue ? `changed ${focusCue}` : 'NONE';
    const diff = pixelDiff(focusedShot, blurredShot);
    const vis = focusVisibleVerdict(diff, ring);
    if (vis.fail)
      lines.push(
        `FLAG\tFOCUS-NOT-VISIBLE\t${target}\tchanged=${diff.changed}/${diff.total} ring=${f.ring} (2.4.7) method=pixel+computed-style confidence=${vis.confidence}`,
      );

    const obs = obscuredVerdict(grid.hits, grid.covered);
    if (obs.fail)
      lines.push(`FLAG\tFOCUS-OBSCURED\t${target}\tfraction=${obs.fraction} (2.4.11) method=elementsFromPoint confidence=inferred`);
    else if (obs.partial) lines.push(`NOTE\tFOCUS-PARTLY-OBSCURED\t${target}\tfraction=${obs.fraction} (2.4.12 AAA, not an AA failure)`);

    const meta = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const type = (el.getAttribute('type') || '').toLowerCase();
      const inForm = !!el.closest('form');
      const submits = type === 'submit' || type === 'image' || (el.tagName === 'BUTTON' && (type === 'submit' || (type === '' && inForm)));
      return {
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role') || '',
        type,
        submits,
        expanded: el.getAttribute('aria-expanded'),
        checked: el.checked === undefined ? null : !!el.checked,
        inDialog: !!el.closest('[role=dialog],[aria-modal=true]'),
      };
    });
    if (meta) {
      const keys = keysForControl(meta);
      const navBefore = guard.navs.length;
      for (const key of keys) {
        await page.keyboard.press(key);
        await sleep(80);
      }
      if (meta.inDialog) {
        await page.keyboard.press('Escape');
        await sleep(80);
        const still = await page.evaluate(() => !!document.activeElement?.closest?.('[role=dialog],[aria-modal=true]'));
        const outside = await page.evaluate(() => {
          const d = document.querySelector('[role=dialog],[aria-modal=true]');
          if (!d) return 0;
          return [...document.querySelectorAll('a[href],button,input,select,textarea')].filter((e) => !d.contains(e) && !e.disabled).length;
        });
        if (still && outside > 0) dialogTrapped = true;
      }
      if (keys.includes('Enter') && meta.tag === 'a' && guard.navs.length === navBefore) {
        const href = f.href || '';
        if (href && !href.startsWith('#') && !/^javascript:/i.test(href))
          lines.push(
            `FLAG\tKEY-INERT\t${target}\tEnter did not navigate (${href.slice(0, 80)}) (2.1.1) method=keyboard-session confidence=inferred`,
          );
      }
    }

    if (!resized && meta && !meta.submits && (meta.tag === 'button' || meta.role === 'button')) {
      resized = true;
      const marked = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return false;
        window.__adaFocusedNode = el;
        return true;
      });
      await page.setViewportSize({ width: 768, height: 700 });
      await sleep(250);
      const alive = await page.evaluate(() => {
        const el = window.__adaFocusedNode;
        return { connected: !!el && el.isConnected };
      });
      await page.setViewportSize(viewport);
      await sleep(100);
      if (marked && !alive.connected)
        lines.push(
          `FLAG\tFOCUS-LOST-ON-RESIZE\t${target}\tfocused node removed on resize (2.4.3) method=keyboard-session confidence=inferred`,
        );
    }

    lines.push(`${i}\t${target}\tscrollDelta=${scrollDelta.x},${scrollDelta.y}\tring=${f.ring}`);
    const trapNow = trapVerdict(stops, { dialogTrapped: false, tabbableCount });
    if (trapNow.trap) {
      lines.push(`FLAG\tKEYBOARD-TRAP\t${target}\t${trapNow.reason} (2.1.2) method=keyboard-session confidence=inferred`);
      break;
    }
  }
  const trap = trapVerdict(stops, { dialogTrapped, tabbableCount });
  if (trap.trap && !lines.some((l) => l.includes('KEYBOARD-TRAP')))
    lines.push(`FLAG\tKEYBOARD-TRAP\t${stops.at(-1)?.target || ''}\t${trap.reason} (2.1.2) method=keyboard-session confidence=inferred`);
  if (page.blockedWrites?.length) lines.push('blocked writes: ' + page.blockedWrites.join(' | '));
  const file = path.join(dir, `${slug(url)}_${width}.txt`);
  fs.writeFileSync(file, lines.join('\n') + '\n');
  console.log(`${url}: ${lines.filter((l) => l.startsWith('FLAG')).length} keyboard flags -> ${file}`);
  await browser.close();
}
