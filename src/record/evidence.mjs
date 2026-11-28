// Evidence record v1: a dated log of what actually ran. Not legal advice and not a conformance claim.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const NOT_TESTED = [
  'JAWS, TalkBack, Narrator, iOS VoiceOver and Safari itself',
  'A human listening to a screen reader, or a test with disabled users',
  'Caption accuracy, alt-text correctness and plain language',
  'Login, payment, purchase, and server-side form errors on live sites',
  'Error announcements that only appear after a real submit',
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}
function redactUrl(u) {
  try {
    const x = new URL(u);
    x.search = '';
    x.hash = '';
    return x.href;
  } catch {
    return String(u || '').replace(/[?#].*$/, '');
  }
}

export function statementDraft({ date, methods, pages, failures, limits = NOT_TESTED }) {
  const methodLine = methods.length ? methods.join('; ') : 'no methods were recorded';
  const result =
    failures > 0
      ? `This run recorded ${failures} candidate barrier group(s) in this scope. See findings.json. Candidates still need a human to confirm them.`
      : `No failures were found in this scope (${pages} page(s)) on ${date || 'the run date'} by the methods listed above.`;
  return [
    '# Accessibility statement (draft)',
    '',
    'This draft is filled only from the test log of this run. It is not legal advice; counsel should review before publishing.',
    '',
    '## What was reviewed',
    '',
    `Target: WCAG 2.2 Level AA. Last reviewed using ${methodLine}. Date: ${date || 'unknown'}. Pages in scope: ${pages}.`,
    '',
    '## Result in this scope',
    '',
    result,
    '',
    '## Known limits',
    '',
    ...limits.map((l) => `- ${l}.`),
    '',
    '## Feedback',
    '',
    'The site owner fills in a contact and a response target before publishing this draft.',
    '',
    'Not legal advice; counsel should review before publishing.',
    '',
  ].join('\n');
}

/**
 * Write record/ beside the report. Returns the folder path.
 * @param {string} dir output folder
 * @param {{doc:object, jobs?:object[], command?:string}} info
 */
export function writeEvidenceRecord(dir, info) {
  const rec = path.join(dir, 'record');
  fs.mkdirSync(rec, { recursive: true });
  const doc = info.doc;
  const run = doc.run || {};
  const date = (run.finishedAt || run.startedAt || '').slice(0, 10);
  const methods = [...new Set((doc.findings || []).flatMap((f) => f.methods || []))];
  const toolMethods = (run.tools || []).map((t) => `${t} (scripted, read-only)`);
  const lines = [];
  const jobs = info.jobs || [];
  for (const j of jobs) {
    const evidence = j.evidence || j.logFile || null;
    let digest = null;
    if (evidence && fs.existsSync(evidence) && fs.statSync(evidence).isFile()) digest = sha256(fs.readFileSync(evidence));
    lines.push(
      JSON.stringify({
        ts: run.finishedAt || new Date().toISOString(),
        tool: j.tool,
        version: run.versions?.tool || null,
        engine: j.engine || 'chromium',
        engineVersion: run.versions?.playwright || null,
        url: redactUrl(j.url || ''),
        status: j.ok ? 'complete' : 'failed',
        inputHash: j.inputHash || null,
        command: info.command || null,
        result: j.ok ? 'finished' : `exit ${j.code}`,
        evidence: evidence ? path.relative(dir, evidence) : null,
        sha256: digest,
        actor: 'automated',
        confidence: j.ok ? 'inferred' : 'needs-review',
      }),
    );
  }
  fs.writeFileSync(path.join(rec, 'test-log.jsonl'), lines.join('\n') + (lines.length ? '\n' : ''));
  const scope = {
    pages: (run.pages || []).map(redactUrl),
    widths: run.widths || [],
    engines: run.engines || ['chromium'],
    tools: run.tools || [],
    notTested: NOT_TESTED,
    readOnly: true,
    note: 'Query strings are removed from URLs in this record. No credentials are stored.',
  };
  fs.writeFileSync(path.join(rec, 'scope.json'), JSON.stringify(scope, null, 2) + '\n');
  const statement = statementDraft({
    date,
    methods: toolMethods.length ? toolMethods : methods,
    pages: (run.pages || []).length,
    failures: doc.summary?.failures || 0,
  });
  fs.writeFileSync(path.join(rec, 'statement-draft.md'), statement);
  const manifest = [];
  const walk = (folder) => {
    for (const name of fs.readdirSync(folder)) {
      if (name === 'manifest.sha256') continue;
      const p = path.join(folder, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else manifest.push(`${sha256(fs.readFileSync(p))}  ${path.relative(rec, p)}`);
    }
  };
  walk(rec);
  const findings = path.join(dir, 'findings.json');
  if (fs.existsSync(findings)) manifest.push(`${sha256(fs.readFileSync(findings))}  ../findings.json`);
  manifest.sort();
  fs.writeFileSync(path.join(rec, 'manifest.sha256'), manifest.join('\n') + '\n');
  return rec;
}
