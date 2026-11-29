#!/usr/bin/env node
// Fail if report templates or docs claim a legal result. Negated mentions ("not … compliant") are allowed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PHRASES = [
  { re: /\bADA[\s-]*compliant\b/gi, label: 'ADA compliant' },
  { re: /\bfully compliant\b/gi, label: 'fully compliant' },
  { re: /\bconforms to WCAG\b/gi, label: 'conforms to WCAG' },
  { re: /\blawsuit-proof\b/gi, label: 'lawsuit-proof' },
  { re: /\bimmune\b/gi, label: 'immune' },
  { re: /\bguarantee(?:s|d)?\b/gi, label: 'guarantee' },
];
const SKIP_DIR = new Set(['node_modules', 'audit-output', 'test', 'docs/sample-report', '.git']);
const EXTS = new Set(['.md', '.mjs', '.html', '.json', '.txt', '.yml']);

function negated(line, index) {
  const win = line.slice(Math.max(0, index - 90), index);
  return /\b(not|never|no|n't|without|avoid|isn't|aren't|does not|do not|don't)\b/i.test(win);
}
function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const p = path.join(dir, name);
    if (name === 'lint-banned.mjs' || name === 'before-v4.4.1.json') continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (p.endsWith(`${path.sep}docs${path.sep}sample-report`)) continue;
      walk(p, out);
    } else if (EXTS.has(path.extname(name))) out.push(p);
  }
}
const files = [];
walk(root, files);
const hits = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const { re, label } of PHRASES) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line))) {
        if (!negated(line, m.index)) hits.push(`${path.relative(root, file)}:${i + 1}: ${label}: ${line.trim().slice(0, 160)}`);
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    }
  });
}
if (hits.length) {
  console.error(`banned phrases (${hits.length}):\n` + hits.join('\n'));
  process.exit(1);
}
console.log(`banned-phrase lint: clean (${files.length} files)`);
