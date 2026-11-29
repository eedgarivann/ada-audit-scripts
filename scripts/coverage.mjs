#!/usr/bin/env node
// Write docs/coverage.md from the rule catalog so SC coverage is auditable.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES } from '../src/findings/rules.mjs';
import { SC } from '../src/findings/wcag.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function renderCoverage(rules = RULES) {
  const bySc = new Map();
  for (const id of Object.keys(SC)) bySc.set(id, []);
  for (const r of rules) {
    if (r.kind === 'info') continue;
    for (const sc of r.sc) {
      if (!bySc.has(sc)) bySc.set(sc, []);
      bySc.get(sc).push(r);
    }
  }
  const lines = [
    '# SC coverage',
    '',
    'Generated from `src/findings/rules.mjs`. A row means at least one scripted check can emit that success criterion. It does not mean every failure mode is found, and it is not a conformance claim.',
    '',
    '| SC | Level | Checks | Kinds |',
    '|---|---|---|---|',
  ];
  const ids = [...bySc.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  let covered = 0;
  for (const id of ids) {
    const meta = SC[id];
    const rulesForSc = bySc.get(id) || [];
    if (rulesForSc.length) covered++;
    const kinds = [...new Set(rulesForSc.map((r) => r.kind))].sort().join(', ') || '—';
    lines.push(`| ${id} ${meta ? meta[0] : ''} | ${meta ? meta[1] : '—'} | ${rulesForSc.length} | ${kinds} |`);
  }
  lines.push('', `${covered} of ${ids.length} catalogued criteria have at least one check.`, '');
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'docs/coverage.md');
  fs.writeFileSync(out, renderCoverage());
  console.log('wrote ' + out);
}
