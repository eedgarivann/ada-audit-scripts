// Offline benchmark scorer. Recall and false positives per success criterion, with a dev / held-out split.
// A case is a local page (matched by path suffix) plus the SCs a failure on that page should cite.
// `passed: true` pages are the false-positive set: any candidate failure there counts against precision.

export function normPath(u) {
  return String(u || '')
    .replace(/[#?].*$/, '')
    .replace(/\/+$/, '')
    .replace(/^https?:\/\/[^/]+/, '');
}
export function samePage(findingUrl, casePath) {
  const a = normPath(findingUrl);
  const b = normPath(casePath);
  if (!a || !b) return false;
  return a === b || a.endsWith('/' + b.replace(/^\//, '')) || a.endsWith(b);
}

function scsOn(doc, casePath) {
  const hit = new Set();
  for (const f of doc.findings || []) {
    if (f.kind !== 'failure') continue;
    const onPage = (f.locations || []).some((l) => samePage(l.url, casePath));
    if (!onPage) continue;
    for (const w of f.wcag || []) if (w.sc) hit.add(w.sc);
  }
  return hit;
}
function failuresOn(doc, casePath) {
  return (doc.findings || []).filter((f) => f.kind === 'failure' && (f.locations || []).some((l) => samePage(l.url, casePath)));
}

function rate(hits, total) {
  if (!total) return null;
  return Math.round((hits / total) * 1000) / 1000;
}

function scoreSplit(doc, cases) {
  let expect = 0,
    got = 0;
  const perSc = {};
  const misses = [];
  let goodPages = 0,
    fpFindings = 0,
    fpPages = 0;
  for (const c of cases) {
    if (c.passed) {
      goodPages++;
      const fps = failuresOn(doc, c.path);
      if (fps.length) {
        fpPages++;
        fpFindings += fps.length;
      }
      continue;
    }
    const have = scsOn(doc, c.path);
    // ACT passed cases: a false positive is flagging the criterion the case passed, not any other finding.
    if (c.mustNotFlag?.length) {
      goodPages++;
      const bad = c.mustNotFlag.filter((sc) => have.has(sc));
      if (bad.length) {
        fpPages++;
        fpFindings += bad.length;
      }
    }
    for (const sc of c.expect || []) {
      expect++;
      perSc[sc] = perSc[sc] || { expect: 0, hit: 0 };
      perSc[sc].expect++;
      if (have.has(sc)) {
        got++;
        perSc[sc].hit++;
      } else misses.push({ id: c.id, sc, path: c.path });
    }
  }
  return {
    cases: cases.length,
    scHits: got,
    scExpected: expect,
    scRecall: rate(got, expect),
    perSc: Object.fromEntries(
      Object.entries(perSc)
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .map(([sc, v]) => [sc, { ...v, recall: rate(v.hit, v.expect) }]),
    ),
    misses,
    goodPages,
    falsePositiveFindings: fpFindings,
    falsePositivePages: fpPages,
    falsePositiveRate: rate(fpPages, goodPages),
  };
}

/** Score a findings document against a corpus (`{cases:[{id,path,expect,passed,split}]}`). */
export function scoreCorpus(doc, corpus) {
  const cases = corpus.cases || [];
  const dev = cases.filter((c) => c.split !== 'held-out');
  const held = cases.filter((c) => c.split === 'held-out');
  return {
    corpus: corpus.name || 'corpus',
    dev: scoreSplit(doc, dev),
    heldOut: scoreSplit(doc, held),
    all: scoreSplit(doc, cases),
  };
}

/**
 * Fail when recall drops more than `maxRecallDrop` or the false-positive rate rises more than `maxFpIncrease`
 * on either the dev set or the held-out set. Rates are fractions (0.02 = 2 points).
 */
export function gateAgainst(actual, baseline, { maxRecallDrop = 0.02, maxFpIncrease = 0.01 } = {}) {
  const problems = [];
  for (const split of ['dev', 'heldOut']) {
    const a = actual[split];
    const b = baseline[split];
    if (!a || !b || a.scRecall == null || b.scRecall == null) continue;
    if (b.scRecall - a.scRecall > maxRecallDrop + 1e-9)
      problems.push(`${split} recall ${a.scRecall} is more than ${maxRecallDrop} below baseline ${b.scRecall}`);
    if (a.falsePositiveRate != null && b.falsePositiveRate != null && a.falsePositiveRate - b.falsePositiveRate > maxFpIncrease + 1e-9)
      problems.push(
        `${split} false-positive rate ${a.falsePositiveRate} is more than ${maxFpIncrease} above baseline ${b.falsePositiveRate}`,
      );
  }
  return { ok: problems.length === 0, problems };
}

export function renderScore(score) {
  const line = (name, s) =>
    `${name}: SC recall ${s.scHits}/${s.scExpected} = ${s.scRecall == null ? 'n/a' : Math.round(s.scRecall * 1000) / 10 + '%'}; false-positive pages ${s.falsePositivePages}/${s.goodPages} (${s.falsePositiveFindings} finding(s))`;
  const lines = [line('dev', score.dev), line('held-out', score.heldOut), line('all', score.all), '', 'Per SC (all):'];
  for (const [sc, v] of Object.entries(score.all.perSc)) lines.push(`  ${sc}  ${v.hit}/${v.expect}`);
  if (score.all.misses.length) {
    lines.push('', 'Misses:');
    for (const m of score.all.misses) lines.push(`  ${m.sc}  ${m.id}  ${m.path}`);
  }
  return lines.join('\n') + '\n';
}
