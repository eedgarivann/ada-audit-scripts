#!/usr/bin/env node
// Offline benchmark: serve test/fixtures, run ada-audit, score recall and false positives, optionally gate on bench/baseline.json.
// Usage: node scripts/bench.mjs [--gate] [--update-baseline] [--tools a,b] [--out dir]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli/ada-audit.mjs';
import { scoreCorpus, gateAgainst, renderScore } from '../src/bench/harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};

const corpus = JSON.parse(fs.readFileSync(path.join(root, 'bench/corpus.json'), 'utf8'));
const tools = opt('--tools', corpus.tools.join(','));
const port = Number(opt('--port', '4187'));
const out = path.resolve(opt('--out', fs.mkdtempSync(path.join(os.tmpdir(), 'ada-bench-'))));
const base = `http://127.0.0.1:${port}`;
const urls = [...new Set(corpus.cases.map((c) => `${base}/${c.path.replace(/^\//, '')}`))];

const server = spawn(process.execPath, [path.join(root, 'test/serve.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('fixture server did not start')), 10000);
  server.stdout.once('data', () => {
    clearTimeout(t);
    resolve();
  });
  server.once('exit', (code) => reject(new Error('fixture server exited ' + code)));
});

let code = 0;
try {
  code = await main(
    [...urls, '--out', out, '--tools', tools, '--widths', '1280', '--format', 'json', '--concurrency', opt('--concurrency', '2'), '-q'],
    { log: () => {} },
  );
  const findingsPath = path.join(out, 'findings.json');
  if (!fs.existsSync(findingsPath)) {
    console.error(`bench: no findings.json (ada-audit exit ${code})`);
    process.exit(3);
  }
  const doc = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
  for (const group of corpus.groups || []) {
    const gOut = path.join(out, 'group-' + group.id);
    const gUrls = group.paths.map((p) => `${base}/${p.replace(/^\//, '')}`);
    await main(
      [
        ...gUrls,
        '--out',
        gOut,
        '--tools',
        (group.tools || ['sample-compare']).join(','),
        '--widths',
        '1280',
        '--format',
        'json',
        '--concurrency',
        '1',
        '-q',
      ],
      { log: () => {} },
    );
    const gDoc = JSON.parse(fs.readFileSync(path.join(gOut, 'findings.json'), 'utf8'));
    doc.findings.push(...gDoc.findings.filter((f) => f.kind === 'failure'));
  }
  const score = scoreCorpus(doc, corpus);
  const payload = {
    measuredAt: new Date().toISOString(),
    toolVersion: doc.generator?.version || null,
    adaExit: code,
    tools: tools.split(','),
    out,
    score,
  };
  const last = path.join(root, 'bench/last-run.json');
  fs.writeFileSync(last, JSON.stringify(payload, null, 2) + '\n');
  process.stdout.write(renderScore(score));
  if (flag('--update-baseline')) {
    const prev = fs.existsSync(path.join(root, 'bench/baseline.json'))
      ? JSON.parse(fs.readFileSync(path.join(root, 'bench/baseline.json'), 'utf8'))
      : {};
    const next = {
      ...prev,
      version: doc.generator?.version || prev.version || null,
      measuredAt: payload.measuredAt,
      tools: payload.tools,
      gate: prev.gate || { maxRecallDrop: 0.02, maxFpIncrease: 0.01 },
      dev: score.dev,
      heldOut: score.heldOut,
      all: {
        scRecall: score.all.scRecall,
        scHits: score.all.scHits,
        scExpected: score.all.scExpected,
        falsePositiveRate: score.all.falsePositiveRate,
        falsePositivePages: score.all.falsePositivePages,
        goodPages: score.all.goodPages,
        perSc: score.all.perSc,
      },
    };
    fs.writeFileSync(path.join(root, 'bench/baseline.json'), JSON.stringify(next, null, 2) + '\n');
    console.error('wrote bench/baseline.json');
  }
  if (flag('--gate')) {
    const baselinePath = path.join(root, 'bench/baseline.json');
    if (!fs.existsSync(baselinePath)) {
      console.error('bench: no bench/baseline.json');
      process.exit(2);
    }
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    const g = gateAgainst(score, baseline, baseline.gate || {});
    if (!g.ok) {
      console.error(g.problems.join('\n'));
      process.exit(1);
    }
    console.error('bench gate: pass');
  }
} finally {
  server.kill();
}
if (code === 3) process.exit(3);
