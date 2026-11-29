// contrast-pixels: text contrast against the rendered background (gradients and images), plus non-text contrast (1.4.11).
// Hides the text, screenshots the box, samples pixels. Read-only: styles are restored. Nothing is submitted.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readUrls, safePage, open, outDir, slug, header, parseRGB } from '../core/lib.mjs';
import { decodePng } from '../core/png.mjs';
import { summarizeTextContrast, contrastRatio } from '../core/contrast-math.mjs';

const args = parseArgs();
const urls = readUrls(args);
if (!urls.length) {
  console.error('usage: node contrast-pixels.mjs --urls ... [--width 1280] [--max 25]');
  process.exit(1);
}
const width = Number(args.width || 1280);
const max = Number(args.max || 25);
const dir = outDir(args, 'contrast-pixels');

function pixelsOf(png) {
  const out = [];
  for (let i = 0; i < png.width * png.height; i++) {
    const o = i * 4;
    out.push([png.data[o], png.data[o + 1], png.data[o + 2], png.data[o + 3]]);
  }
  return out;
}

async function textNodes(page, limit) {
  return page.evaluate((limit) => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const text = n.textContent.replace(/\s+/g, ' ').trim();
      if (text.length < 3) continue;
      const el = n.parentElement;
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rect = range.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;
      if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) continue;
      out.push({
        text: text.slice(0, 48),
        color: cs.color,
        fontSize: parseFloat(cs.fontSize),
        weight: cs.fontWeight,
        x: Math.max(0, rect.x),
        y: Math.max(0, rect.y),
        w: Math.min(rect.width, innerWidth - Math.max(0, rect.x)),
        h: Math.min(rect.height, 48),
      });
      if (out.length >= limit) break;
    }
    return out;
  }, limit);
}

for (const url of urls) {
  const { browser, page } = await safePage(args, { width, height: width < 800 ? 844 : 900 });
  await open(page, url, { strategy: 'settle' });
  const lines = [header('contrast-pixels', `${url} width=${width} method=pixel-sample`)];
  const nodes = await textNodes(page, max);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const fg = parseRGB(node.color);
    if (!fg) continue;
    const clip = {
      x: Math.max(0, Math.floor(node.x)),
      y: Math.max(0, Math.floor(node.y)),
      width: Math.max(2, Math.min(Math.ceil(node.w), width - 1)),
      height: Math.max(2, Math.min(Math.ceil(node.h), 80)),
    };
    if (clip.x + clip.width > width) clip.width = width - clip.x;
    if (clip.width < 2 || clip.height < 2) continue;
    await page.evaluate((idx) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n,
        seen = -1;
      while ((n = walker.nextNode())) {
        const text = n.textContent.replace(/\s+/g, ' ').trim();
        if (text.length < 3) continue;
        const el = n.parentElement;
        if (!el) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const rect = range.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;
        if (rect.bottom < 0 || rect.top > innerHeight) continue;
        seen++;
        if (seen === idx) {
          el.dataset.adaPrevColor = el.style.color;
          el.dataset.adaPrevShadow = el.style.textShadow;
          el.style.color = 'transparent';
          el.style.textShadow = 'none';
          window.__adaEl = el;
          break;
        }
      }
    }, i);
    let png;
    try {
      png = decodePng(await page.screenshot({ clip, type: 'png' }));
    } catch {
      png = null;
    }
    await page.evaluate(() => {
      const el = window.__adaEl;
      if (!el) return;
      el.style.color = el.dataset.adaPrevColor || '';
      el.style.textShadow = el.dataset.adaPrevShadow || '';
      delete el.dataset.adaPrevColor;
      delete el.dataset.adaPrevShadow;
      window.__adaEl = null;
    });
    if (!png) continue;
    const summary = summarizeTextContrast(fg, pixelsOf(png), { fontSizePx: node.fontSize, fontWeight: node.weight });
    if (summary.samples < 8) continue;
    const ancestor = await page.evaluate((idx) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n,
        seen = -1;
      while ((n = walker.nextNode())) {
        if (n.textContent.replace(/\s+/g, ' ').trim().length < 3) continue;
        seen++;
        if (seen !== idx) continue;
        let e = n.parentElement;
        while (e) {
          const b = getComputedStyle(e).backgroundColor;
          if (b && !/rgba\(0,\s*0,\s*0,\s*0\)|transparent/.test(b)) return b;
          e = e.parentElement;
        }
        return 'rgb(255, 255, 255)';
      }
      return null;
    }, i);
    const ancestorRatio = ancestor ? contrastRatio(fg, parseRGB(ancestor)) : null;
    const two = summary.failsMedian && ancestorRatio != null && ancestorRatio < summary.threshold;
    if (summary.failsMedian)
      lines.push(
        `FLAG\tTEXT-CONTRAST-MEDIAN\t"${node.text}"\tmedian ${summary.median}:1 worst ${summary.worst}:1 threshold ${summary.threshold}:1 samples=${summary.samples}\t(1.4.3) method=pixel-sample confidence=${two ? 'verified' : 'inferred'}`,
      );
    else if (summary.failsWorst)
      lines.push(
        `NOTE\tTEXT-CONTRAST-WORST\t"${node.text}"\tworst ${summary.worst}:1 median ${summary.median}:1 (edge pixel only, not a failure by itself) method=pixel-sample`,
      );
  }
  const borders = await page.evaluate(() =>
    [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]), select, textarea')]
      .filter((e) => e.offsetWidth > 8 && e.offsetHeight > 8)
      .slice(0, 8)
      .map((e) => {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        return {
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
          bw: parseFloat(cs.borderTopWidth) || 0,
          color: cs.borderTopColor,
          id: e.id || e.name || e.tagName.toLowerCase(),
        };
      }),
  );
  for (const b of borders) {
    if (b.bw < 1) continue;
    const pad = 4;
    const clip = {
      x: Math.max(0, Math.floor(b.x - pad)),
      y: Math.max(0, Math.floor(b.y - pad)),
      width: Math.min(Math.ceil(b.w + pad * 2), width),
      height: Math.min(Math.ceil(b.h + pad * 2), 120),
    };
    if (clip.x + clip.width > width) clip.width = Math.max(2, width - clip.x);
    let png;
    try {
      png = decodePng(await page.screenshot({ clip, type: 'png' }));
    } catch {
      continue;
    }
    const fg = parseRGB(b.color);
    if (!fg) continue;
    const adjacent = [];
    const left = Math.max(0, Math.round(b.x - clip.x));
    const top = Math.max(0, Math.round(b.y - clip.y));
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        if (!(x < left - 2 || y < top - 2)) continue;
        const o = (y * png.width + x) * 4;
        if (png.data[o + 3] < 200) continue;
        adjacent.push([png.data[o], png.data[o + 1], png.data[o + 2]]);
      }
    }
    if (adjacent.length < 8) continue;
    const bg = [0, 1, 2].map((i) => {
      const s = adjacent.map((p) => p[i]).sort((a, c) => a - c);
      return s[Math.floor(s.length / 2)];
    });
    const ratio = contrastRatio(fg, bg);
    if (ratio != null && ratio < 3)
      lines.push(
        `FLAG\tNONTEXT-CONTRAST\t${b.id}\t${ratio}:1 border vs rendered adjacent (1.4.11) method=pixel-sample+computed-border confidence=inferred`,
      );
  }
  const file = path.join(dir, `${slug(url)}_${width}.txt`);
  fs.writeFileSync(file, lines.join('\n') + '\n');
  console.log(`${url}: ${lines.filter((l) => l.startsWith('FLAG')).length} contrast flags -> ${file}`);
  await browser.close();
}
