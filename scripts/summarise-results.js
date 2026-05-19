#!/usr/bin/env node
// scripts/summarise-results.js
// Parse a k6 JSON output file and print a human-readable summary.
//
// Usage:
//   node scripts/summarise-results.js results/uat/seed-100k/20260513_120000.json

const fs   = require('fs');
const path = require('path');

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/summarise-results.js <results-file.json>');
  process.exit(1);
}

const lines = fs.readFileSync(file, 'utf8').trim().split('\n');

// k6 JSON output is newline-delimited JSON (one object per line)
// We care about two types: "Metric" and "Point"
const metrics = {};

for (const line of lines) {
  let obj;
  try { obj = JSON.parse(line); } catch { continue; }

  if (obj.type === 'Metric') {
    metrics[obj.data.name] = { type: obj.data.type, contains: obj.data.contains, values: {} };
  }

  if (obj.type === 'Point') {
    const m = metrics[obj.metric];
    if (!m) continue;
    const v = obj.data.value;

    if (m.type === 'counter') {
      m.values.count = (m.values.count || 0) + v;
    }
    if (m.type === 'rate') {
      m.values.pass  = (m.values.pass  || 0) + (v === 1 ? 1 : 0);
      m.values.total = (m.values.total || 0) + 1;
    }
    if (m.type === 'trend') {
      if (!m.values.all) m.values.all = [];
      m.values.all.push(v);
    }
  }
}

// ── Helper: percentile ────────────────────────────────────────────────────────
function pct(arr, p) {
  if (!arr || arr.length === 0) return 'N/A';
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return (sorted[idx] / 1000).toFixed(2) + 's';
}

function avg(arr) {
  if (!arr || arr.length === 0) return 'N/A';
  return (arr.reduce((a, b) => a + b, 0) / arr.length / 1000).toFixed(2) + 's';
}

// ── Extract key metrics ───────────────────────────────────────────────────────
const iterations     = metrics['iterations']?.values?.count          || 0;
const createSuccess  = metrics['ps_create_success']?.values?.count   || 0;
const createFailure  = metrics['ps_create_failure']?.values?.count   || 0;
const txSuccess      = metrics['transaction_success'];
const txSuccessRate  = txSuccess
  ? ((txSuccess.values.pass / txSuccess.values.total) * 100).toFixed(2) + '%'
  : 'N/A';

const httpFailed    = metrics['http_req_failed'];
const httpFailRate  = httpFailed
  ? (((httpFailed.values.total - httpFailed.values.pass) / httpFailed.values.total) * 100).toFixed(2) + '%'
  : 'N/A';

const createDur  = metrics['ps_create_duration']?.values?.all;
const txDur      = metrics['transaction_duration']?.values?.all;

// ── Print summary ─────────────────────────────────────────────────────────────
console.log('\n╔══════════════════════════════════════════════════════╗');
console.log('║         PUBLIC SERVICE LOAD TEST — SUMMARY          ║');
console.log('╠══════════════════════════════════════════════════════╣');
console.log(`║  File: ${path.basename(file).padEnd(45)}║`);
console.log('╠══════════════════════════════════════════════════════╣');
console.log('║  APPLICATION COUNTS                                  ║');
console.log(`║    Total iterations run   : ${String(iterations).padEnd(24)}║`);
console.log(`║    ✅ Successfully created : ${String(createSuccess).padEnd(24)}║`);
console.log(`║    ❌ Failed to create     : ${String(createFailure).padEnd(24)}║`);
console.log(`║    Transaction success    : ${txSuccessRate.padEnd(24)}║`);
console.log(`║    HTTP failure rate      : ${httpFailRate.padEnd(24)}║`);
console.log('╠══════════════════════════════════════════════════════╣');
console.log('║  LATENCY (CREATE API)                                ║');
console.log(`║    Avg                    : ${avg(createDur).padEnd(24)}║`);
console.log(`║    p95                    : ${pct(createDur, 95).padEnd(24)}║`);
console.log(`║    p99                    : ${pct(createDur, 99).padEnd(24)}║`);
console.log('╠══════════════════════════════════════════════════════╣');
console.log('║  LATENCY (FULL LIFECYCLE)                            ║');
console.log(`║    Avg                    : ${avg(txDur).padEnd(24)}║`);
console.log(`║    p95                    : ${pct(txDur, 95).padEnd(24)}║`);
console.log(`║    p99                    : ${pct(txDur, 99).padEnd(24)}║`);
console.log('╠══════════════════════════════════════════════════════╣');

// ── Threshold checks ──────────────────────────────────────────────────────────
const checks = [
  { label: 'Success rate > 95%',     pass: txSuccess && (txSuccess.values.pass / txSuccess.values.total) > 0.95 },
  { label: 'No failures',            pass: createFailure === 0 },
  { label: 'HTTP error rate < 1%',   pass: httpFailed  && ((httpFailed.values.total - httpFailed.values.pass) / httpFailed.values.total) < 0.01 },
];

console.log('║  THRESHOLD CHECKS                                    ║');
for (const c of checks) {
  const icon   = c.pass ? '✅' : '❌';
  const status = c.pass ? 'PASS' : 'FAIL';
  console.log(`║    ${icon} ${c.label.padEnd(28)} ${status.padEnd(9)}║`);
}
console.log('╚══════════════════════════════════════════════════════╝\n');

if (createFailure > 0) {
  console.log(`⚠️  ${createFailure} application(s) failed to create.`);
  console.log('   Check the terminal output above for [ps] error lines with HTTP status codes.\n');
}
