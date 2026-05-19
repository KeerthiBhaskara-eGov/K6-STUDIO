// scenarios/seed-100k.js
// Bulk seeding: 100,000 applications at safe, sustained throughput.
//
// Defaults (all overridable via env vars):
//   VUS          = 20      — calibrated safe ceiling from seed-calibrate run
//   ITERATIONS   = 100000
//   THINK_TIME   = 0.5     — seconds of sleep between iterations (reduces burst pressure)
//   ABORT_ON_ERROR = true  — abort if error thresholds are breached
//   ERROR_RATE   = 0.02    — abort if HTTP failure rate exceeds 2%
//   SUCCESS_RATE = 0.95    — abort if transaction success drops below 95%
//
// Usage:
//   ./scripts/run-test.sh uat seed-100k
//   k6 run --env TARGET=uat --env VUS=25 k6/scenarios/seed-100k.js
//   k6 run --env TARGET=uat --env ITERATIONS=10000 k6/scenarios/seed-100k.js  (partial run)

import { sleep } from 'k6';
import { runApplicationLifecycle } from './application-lifecycle.js';
import { environments, defaultEnv } from '../config/environments.js';

const TARGET       = __ENV.TARGET          || defaultEnv;
const env          = environments[TARGET];
const ITERATIONS   = parseInt(__ENV.ITERATIONS   || '100000', 10);
const VUS          = parseInt(__ENV.VUS          || '20',     10);
const THINK_TIME   = parseFloat(__ENV.THINK_TIME || '0.5');        // seconds
const ABORT        = (__ENV.ABORT_ON_ERROR       || 'true') === 'true';
const ERROR_RATE   = parseFloat(__ENV.ERROR_RATE  || '0.02');      // 2%
const SUCCESS_RATE = parseFloat(__ENV.SUCCESS_RATE || '0.95');     // 95%

export const options = {
  scenarios: {
    seed: {
      executor:     'shared-iterations',
      vus:          VUS,
      iterations:   ITERATIONS,
      maxDuration:  '10h',   // headroom for worst-case retry storms
      gracefulStop: '30s',   // let in-flight retries finish cleanly
      tags:         { scenario: 'main' },
    },
  },
  thresholds: {
    'transaction_success': [{
      threshold:      `rate>=${SUCCESS_RATE}`,
      abortOnFail:    ABORT,
      delayAbortEval: '60s',  // ignore early noise during pod warm-up
    }],
    'http_req_failed': [{
      threshold:      `rate<=${ERROR_RATE}`,
      abortOnFail:    ABORT,
      delayAbortEval: '60s',
    }],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export default function () {
  runApplicationLifecycle(env, __ITER);

  // Progress checkpoint — logged once every 1000 iterations across all VUs
  if (__ITER > 0 && __ITER % 1000 === 0) {
    console.log(`[seed] checkpoint: ${__ITER} / ${ITERATIONS} iterations dispatched`);
  }

  if (THINK_TIME > 0) sleep(THINK_TIME);
}

export function handleSummary(data) {
  const completed   = data.metrics['iterations']?.values?.count        ?? 0;
  const successRate = data.metrics['transaction_success']?.values?.rate;
  const errorRate   = data.metrics['http_req_failed']?.values?.rate;
  const avgDuration = data.metrics['ps_create_duration']?.values?.avg;
  const p95Duration = data.metrics['ps_create_duration']?.values?.['p(95)'];
  const created     = data.metrics['ps_create_success']?.values?.count  ?? 0;
  const failed      = data.metrics['ps_create_failure']?.values?.count  ?? 0;

  const fmt = (v, suffix = '') => v != null ? v.toFixed(2) + suffix : 'N/A';
  const pct  = (v)              => v != null ? (v * 100).toFixed(2) + '%' : 'N/A';
  const ms   = (v)              => v != null ? (v).toFixed(0) + ' ms' : 'N/A';

  const aborted    = completed < ITERATIONS;
  const stopReason = aborted
    ? (ABORT ? '❌  ABORTED — threshold breached' : '⚠️   INCOMPLETE — time limit or manual stop')
    : '✅  COMPLETED — all iterations finished';

  const throughput = data.state?.testRunDurationMs > 0
    ? (completed / (data.state.testRunDurationMs / 1000)).toFixed(2)
    : 'N/A';

  console.log('\n╔══════════════════════════════════════════════════════╗');
  console.log('║              SEED RUN SUMMARY                       ║');
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  ${stopReason.padEnd(52)}║`);
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  Applications created  : ${String(created).padEnd(27)}║`);
  console.log(`║  Applications failed   : ${String(failed).padEnd(27)}║`);
  console.log(`║  Iterations completed  : ${String(completed).padEnd(6)} / ${String(ITERATIONS).padEnd(20)}║`);
  console.log(`║  Success rate          : ${pct(successRate).padEnd(27)}║`);
  console.log(`║  HTTP error rate       : ${pct(errorRate).padEnd(27)}║`);
  console.log(`║  Throughput            : ${(throughput + ' apps/sec').padEnd(27)}║`);
  console.log(`║  Avg create duration   : ${ms(avgDuration).padEnd(27)}║`);
  console.log(`║  p95 create duration   : ${ms(p95Duration).padEnd(27)}║`);
  console.log('╠══════════════════════════════════════════════════════╣');

  if (aborted && ABORT) {
    const remaining = ITERATIONS - completed;
    console.log(`║  Remaining             : ${String(remaining).padEnd(27)}║`);
    console.log(`║  Resume with:                                        ║`);
    console.log(`║  --env ITERATIONS=${String(remaining).padEnd(33)}║`);
  }

  console.log('╚══════════════════════════════════════════════════════╝\n');

  return { stdout: '\n' };
}
