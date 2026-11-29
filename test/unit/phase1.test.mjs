import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decodePng, encodePng } from '../../src/core/png.mjs';
import { contrastRatio, summarizeTextContrast, summarizeNonTextContrast, compositeOver } from '../../src/core/contrast-math.mjs';
import { settlePlan } from '../../src/core/settle.mjs';
import {
  inputHash,
  shouldSkip,
  chunkJobs,
  incompleteBanner,
  isBrowserCrash,
  saveStateAtomic,
  loadState,
  emptyState,
} from '../../src/core/checkpoint.mjs';
import { nameContainsVisibleLabel } from '../../src/core/ax-name.mjs';
import { keysForControl, trapVerdict, unexpectedScroll } from '../../src/core/keyboard-session.mjs';
import { pixelDiff, focusVisibleVerdict, obscuredVerdict } from '../../src/core/focus-pixels.mjs';
import { scoreCorpus, gateAgainst } from '../../src/bench/harness.mjs';
import { statementDraft } from '../../src/record/evidence.mjs';
import { litigationPriority } from '../../src/findings/priority.mjs';
import { RULES } from '../../src/findings/rules.mjs';
import { renderCoverage } from '../../scripts/coverage.mjs';

test('png round-trip keeps pixel colours', () => {
  const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 10, 20, 30, 255]);
  const png = decodePng(encodePng(2, 2, rgba));
  assert.equal(png.width, 2);
  assert.deepEqual([...png.data], [...rgba]);
});

test('contrast maths: alpha composite, large text, median vs worst', () => {
  assert.ok(contrastRatio([0, 0, 0], [255, 255, 255]) > 20);
  const over = compositeOver([255, 255, 255, 0.5], [0, 0, 0]);
  assert.ok(over[0] > 100 && over[0] < 150);
  const summary = summarizeTextContrast(
    [230, 230, 230],
    [
      [255, 255, 255, 255],
      [243, 243, 243, 255],
      [250, 250, 250, 255],
      [0, 0, 0, 10],
    ],
    { fontSizePx: 16, fontWeight: 400 },
  );
  assert.equal(summary.samples, 3);
  assert.equal(summary.failsMedian, true);
  assert.equal(summary.threshold, 4.5);
  const large = summarizeTextContrast([90, 90, 90], [[255, 255, 255, 255]], { fontSizePx: 24, fontWeight: 400 });
  assert.equal(large.threshold, 3);
  assert.equal(large.failsMedian, false);
  const nt = summarizeNonTextContrast(
    [
      [221, 221, 221, 255],
      [221, 221, 221, 255],
    ],
    [
      [255, 255, 255, 255],
      [255, 255, 255, 255],
    ],
  );
  assert.equal(nt.fails, true);
});

test('settle plan uses one budget and does not stack a second full wait', () => {
  const plan = settlePlan({ engine: 'webkit' });
  assert.equal(plan.engine, 'webkit');
  assert.equal(plan.gotoTimeout, 45000);
  assert.equal(plan.firstWait, 'domcontentloaded');
  assert.equal(plan.retryWait, 'load');
  assert.ok(plan.networkQuietMs <= 1500);
  assert.equal(settlePlan({ engine: 'firefox', explicitMs: 12000 }).gotoTimeout, 12000);
});

test('checkpoints skip a finished unit only when the hash and version match', () => {
  const job = { id: 'axe-1', tool: 'axe', args: ['--urls', 'http://example.test', '--out', '/tmp/x'] };
  const state = emptyState();
  state.units = {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ada-ck-'));
  assert.equal(shouldSkip(state, job, '4.5.0'), false);
  state.units[`${job.tool}\u0001${job.args.join('\u0001')}`] = {
    status: 'complete',
    inputHash: inputHash(job, '4.5.0'),
    toolVersion: '4.5.0',
  };
  assert.equal(shouldSkip(state, job, '4.5.0'), true);
  assert.equal(shouldSkip(state, job, '4.5.1'), false);
  saveStateAtomic(dir, state);
  assert.equal(loadState(dir).units[Object.keys(state.units)[0]].status, 'complete');
  assert.equal(chunkJobs([1, 2, 3, 4, 5], 2).length, 3);
  assert.equal(incompleteBanner(3, 3), null);
  assert.match(incompleteBanner(1, 4), /Incomplete run: 1 of 4/);
  assert.equal(isBrowserCrash('connect ECONNREFUSED 127.0.0.1:9222'), true);
  assert.equal(isBrowserCrash('usage: node x'), false);
});

test('2.5.3 name contains the visible label, and icon-only controls are not applicable', () => {
  assert.equal(nameContainsVisibleLabel('Search the site', 'Search').pass, true);
  assert.equal(nameContainsVisibleLabel('Go', 'Search').pass, false);
  assert.equal(nameContainsVisibleLabel('Cart, 1 item', 'Cart').pass, true);
  assert.equal(nameContainsVisibleLabel('Buy now', 'Add to cart').pass, false);
  assert.equal(nameContainsVisibleLabel('Cart', '').applicable, false);
});

test('keyboard session refuses submit and detects a trap and an in-view scroll', () => {
  assert.deepEqual(keysForControl({ tag: 'button', type: 'submit', submits: true }), []);
  assert.deepEqual(keysForControl({ tag: 'button', type: 'button' }), ['Enter', 'Space']);
  assert.deepEqual(keysForControl({ tag: 'a', role: 'link' }), ['Enter']);
  assert.deepEqual(keysForControl({ tag: 'input', type: 'checkbox' }), ['Space']);
  assert.equal(trapVerdict([{ target: 'a' }, { target: 'a' }, { target: 'a' }], { tabbableCount: 3 }).trap, true);
  assert.equal(trapVerdict([{ target: 'a' }, { target: 'a' }, { target: 'a' }], { tabbableCount: 1 }).trap, false);
  assert.equal(trapVerdict([{ target: 'body' }, { target: 'body' }, { target: 'body' }]).trap, false);
  assert.equal(
    trapVerdict(
      ['a', 'b', 'a', 'b'].map((k) => ({ trapKey: k })),
      { tabbableCount: 4 },
    ).trap,
    true,
  );
  assert.equal(trapVerdict([{ target: 'a' }, { target: 'b' }], { dialogTrapped: true }).trap, true);
  assert.equal(unexpectedScroll({ wasInView: true, scrollDelta: { x: 0, y: 120 } }), true);
  assert.equal(unexpectedScroll({ wasInView: false, scrollDelta: { x: 0, y: 400 } }), false);
  assert.equal(unexpectedScroll({ wasInView: true, scrollDelta: { x: 222, y: 0 }, viewportWidth: 1440, viewportHeight: 900 }), false);
});

test('focus pixels: no change and no ring is a verified miss; a ring is not', () => {
  const blank = { width: 2, height: 2, data: new Uint8Array(16).fill(255) };
  const diff = pixelDiff(blank, blank);
  assert.equal(focusVisibleVerdict(diff, 'NONE').fail, true);
  assert.equal(focusVisibleVerdict(diff, 'NONE').confidence, 'verified');
  assert.equal(focusVisibleVerdict(diff, 'outline 3px rgb(0, 0, 0)').fail, false);
  assert.equal(obscuredVerdict(9, 9).fail, true);
  assert.equal(obscuredVerdict(9, 4).partial, true);
  assert.equal(obscuredVerdict(9, 4).fail, false);
});

test('benchmark gate fails a recall drop or a false-positive rise, including held-out', () => {
  const corpus = {
    cases: [
      { id: 'a', path: '/a.html', expect: ['1.1.1', '2.4.7'], split: 'dev' },
      { id: 'g', path: '/g.html', passed: true, split: 'dev' },
      { id: 'h', path: '/h.html', expect: ['2.5.3'], split: 'held-out' },
      { id: 'hg', path: '/hg.html', passed: true, split: 'held-out' },
    ],
  };
  const doc = {
    findings: [
      { kind: 'failure', wcag: [{ sc: '1.1.1' }], locations: [{ url: 'http://127.0.0.1/a.html' }] },
      { kind: 'failure', wcag: [{ sc: '2.4.7' }], locations: [{ url: 'http://127.0.0.1/a.html' }] },
      { kind: 'failure', wcag: [{ sc: '2.5.3' }], locations: [{ url: 'http://127.0.0.1/h.html' }] },
    ],
  };
  const score = scoreCorpus(doc, corpus);
  assert.equal(score.dev.scRecall, 1);
  assert.equal(score.dev.falsePositiveRate, 0);
  assert.equal(score.heldOut.scRecall, 1);
  const worse = structuredClone(score);
  worse.dev.scRecall = 0.9;
  assert.equal(gateAgainst(worse, score).ok, false);
  const fp = structuredClone(score);
  fp.heldOut.falsePositiveRate = 0.05;
  assert.equal(gateAgainst(fp, score).ok, false);
  assert.equal(gateAgainst(score, score).ok, true);
  const act = scoreCorpus(
    {
      findings: [
        { kind: 'failure', wcag: [{ sc: '1.4.3' }], locations: [{ url: 'http://127.0.0.1/act/pass.html' }] },
        { kind: 'failure', wcag: [{ sc: '4.1.2' }], locations: [{ url: 'http://127.0.0.1/act/pass.html' }] },
        { kind: 'failure', wcag: [{ sc: '1.1.1' }], locations: [{ url: 'http://127.0.0.1/act/fail.html' }] },
      ],
    },
    {
      cases: [
        { id: 'p', path: 'act/pass.html', split: 'held-out', mustNotFlag: ['1.4.3'] },
        { id: 'f', path: 'act/fail.html', split: 'held-out', expect: ['1.1.1'] },
      ],
    },
  );
  assert.equal(act.heldOut.scRecall, 1);
  assert.equal(act.heldOut.falsePositivePages, 1);
  assert.equal(act.heldOut.goodPages, 1);
});

test('statement draft names methods and avoids banned claims', () => {
  const text = statementDraft({ date: '2026-11-28', methods: ['axe (scripted, read-only)'], pages: 2, failures: 0 });
  assert.match(text, /axe \(scripted, read-only\)/);
  assert.match(text, /No failures were found in this scope/);
  assert.match(text, /Not legal advice/);
  assert.doesNotMatch(text, /ADA compliant|fully compliant|conforms to WCAG|lawsuit-proof|\bguarantee\b/i);
  assert.equal(litigationPriority('contrast'), 'high');
  assert.equal(litigationPriority('reading-order'), 'medium');
});

test('phase 1 rules map the manual-step gaps and the new checks', () => {
  const byId = new Map(RULES.map((r) => [r.id, r]));
  assert.ok(byId.get('context-change/onfocus-blur').sc.includes('3.2.1'));
  assert.ok(byId.get('inventory/no-headings').sc.includes('2.4.6'));
  assert.ok(byId.get('inventory/no-title').sc.includes('2.4.2'));
  assert.ok(byId.get('ax-tree/name-not-label').sc.includes('2.5.3'));
  assert.ok(byId.get('contrast-pixels/nontext-contrast').sc.includes('1.4.11'));
  assert.ok(byId.get('keyboard-journey/keyboard-trap').sc.includes('2.1.2'));
  assert.equal(byId.get('keyboard-journey/focus-not-visible').confidence, 'needs-review');
  const md = renderCoverage();
  assert.match(md, /\| 1\.4\.11 /);
  assert.match(md, /\| 2\.5\.3 /);
  assert.match(md, /not a conformance claim/);
});
