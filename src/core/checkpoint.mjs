// Resumable-run manifest. One unit per tool job. Completed units with the same input hash and tool version are skipped.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function unitKey(job) {
  return [job.tool, ...(job.args || [])].join('\u0001');
}
export function inputHash(job, version) {
  return crypto
    .createHash('sha256')
    .update(`${version}\n${unitKey(job)}`)
    .digest('hex')
    .slice(0, 16);
}
export function emptyState(extra = {}) {
  return { version: 1, units: {}, ...extra };
}
export function loadState(dir) {
  const f = path.join(dir, 'run-state.json');
  if (!fs.existsSync(f)) return emptyState();
  try {
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!s.units) s.units = {};
    return s;
  } catch {
    return emptyState();
  }
}
/** Atomic write: .tmp then rename, so a killed process never leaves a half-written manifest. */
export function saveStateAtomic(dir, state) {
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'run-state.json');
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
  fs.renameSync(tmp, f);
}
export function shouldSkip(state, job, version) {
  const u = state.units?.[unitKey(job)];
  return !!(u && u.status === 'complete' && u.inputHash === inputHash(job, version) && u.toolVersion === version);
}
export function markUnit(state, job, version, patch) {
  const key = unitKey(job);
  state.units[key] = {
    id: job.id,
    tool: job.tool,
    status: 'pending',
    inputHash: inputHash(job, version),
    toolVersion: version,
    ...(state.units[key] || {}),
    ...patch,
  };
  return state.units[key];
}
/** Split jobs into chunks. size < 1 means one chunk (the whole list). */
export function chunkJobs(jobs, size) {
  const n = Number(size) || 0;
  if (n < 1) return [jobs];
  const out = [];
  for (let i = 0; i < jobs.length; i += n) out.push(jobs.slice(i, i + n));
  return out;
}
export function isBrowserCrash(text) {
  return /ECONNREFUSED|browser has been closed|Target closed|Connection closed|socket hang up|Browser closed/i.test(String(text || ''));
}
export function incompleteBanner(done, total) {
  if (done >= total) return null;
  return `Incomplete run: ${done} of ${total} units. Reports cover finished units only. Resume with: ada-audit --resume --out <dir>`;
}
export function writeHeartbeat(dir, payload) {
  const f = path.join(dir, 'heartbeat.json');
  const tmp = `${f}.${process.pid}.tmp`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify({ ...payload, at: new Date().toISOString() }) + '\n');
  fs.renameSync(tmp, f);
}
export function writeChunk(dir, index, results) {
  const d = path.join(dir, 'chunks');
  fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, `chunk-${String(index + 1).padStart(3, '0')}.json`);
  const tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ index, results }, null, 2) + '\n');
  fs.renameSync(tmp, f);
  return f;
}
