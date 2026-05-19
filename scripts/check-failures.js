#!/usr/bin/env node
// scripts/check-failures.js
// Reads a k6 JSON results file and prints every failed HTTP request.
// Useful for diagnosing which applications failed and why.
//
// Usage:
//   node scripts/check-failures.js results/uat/seed-100k/20260513_120000.json
//   node scripts/check-failures.js results/uat/seed-100k/20260513_120000.json --limit 20

const fs   = require('fs');
const path = require('path');

const file  = process.argv[2];
const limit = parseInt(process.argv[3] === '--limit' ? process.argv[4] : '50', 10);

if (!file) {
  console.error('Usage: node scripts/check-failures.js <results.json> [--limit N]');
  process.exit(1);
}

const lines   = fs.readFileSync(file, 'utf8').trim().split('\n');
const failures = [];
let   total    = 0;
let   failed   = 0;

for (const line of lines) {
  let obj;
  try { obj = JSON.parse(line); } catch { continue; }

  // k6 emits one Point per HTTP request when using --out json
  if (obj.type === 'Point' && obj.metric === 'http_req_failed') {
    total++;
    if (obj.data.value === 1) {
      failed++;
      failures.push({
        time:   new Date(obj.data.time).toISOString(),
        url:    obj.data.tags?.url    || 'unknown',
        status: obj.data.tags?.status || 'unknown',
        name:   obj.data.tags?.name   || 'unknown',
        vu:     obj.data.tags?.vu     || 'unknown',
        iter:   obj.data.tags?.iter   || 'unknown',
      });
    }
  }
}

// ── Summary ───────────────────────────────────────────────────────────────────
console.log('\n╔══════════════════════════════════════════════════╗');
console.log('║           FAILURE ANALYSIS REPORT               ║');
console.log('╠══════════════════════════════════════════════════╣');
console.log(`║  Total HTTP requests : ${String(total).padEnd(26)}║`);
console.log(`║  Failed requests     : ${String(failed).padEnd(26)}║`);
console.log(`║  Failure rate        : ${(failed/total*100).toFixed(3).padEnd(25)}%║`);
console.log('╚══════════════════════════════════════════════════╝');

if (failures.length === 0) {
  console.log('\n✅ No failures found — all applications created successfully!\n');
  process.exit(0);
}

// ── Group failures by status code ─────────────────────────────────────────────
const byStatus = {};
for (const f of failures) {
  byStatus[f.status] = (byStatus[f.status] || 0) + 1;
}

console.log('\n── Failures by HTTP Status ──────────────────────────');
for (const [status, count] of Object.entries(byStatus).sort()) {
  const meaning = {
    '0':   'Connection refused / timeout',
    '400': 'Bad Request — payload issue',
    '401': 'Unauthorized — token expired',
    '403': 'Forbidden — role/permission issue',
    '404': 'Not Found — wrong URL or serviceCode',
    '429': 'Rate Limited — too many requests',
    '500': 'Internal Server Error',
    '502': 'Bad Gateway — Kong/proxy issue',
    '503': 'Service Unavailable — server overloaded',
    '504': 'Gateway Timeout',
  }[status] || 'Unknown';
  console.log(`  HTTP ${status.padEnd(4)} : ${String(count).padEnd(6)} — ${meaning}`);
}

// ── Print individual failures (up to limit) ───────────────────────────────────
const shown = failures.slice(0, limit);
console.log(`\n── First ${shown.length} Failures (of ${failures.length} total) ──────────────────────`);
for (const f of shown) {
  console.log(`  [${f.time}] VU=${f.vu} iter=${f.iter} status=${f.status} url=${f.url}`);
}

if (failures.length > limit) {
  console.log(`\n  ... and ${failures.length - limit} more. Re-run with --limit ${failures.length} to see all.`);
}

// ── Diagnosis advice ──────────────────────────────────────────────────────────
console.log('\n── What to do ───────────────────────────────────────');
if (byStatus['401']) console.log('  401: Token expired mid-run — auth.js auto-retries, but check token TTL in UAT.');
if (byStatus['400']) console.log('  400: Check payload — serviceCode, module, or businessService may be wrong.');
if (byStatus['500']) console.log('  500: Server error — check application logs on the UAT server.');
if (byStatus['503'] || byStatus['504']) console.log('  503/504: Server overloaded — reduce VU count or add think time.');
if (byStatus['0'])   console.log('  0: Connection refused — check if UAT server is up and reachable.');
console.log('');
