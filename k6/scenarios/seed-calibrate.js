// scenarios/seed-calibrate.js
// Quick throughput check: 50 VUs, 1,000 iterations (~2 min).
// Run this before seed-100k to confirm throughput and estimate total time.
//
// Usage: ./scripts/run-test.sh uat seed-calibrate

import { sleep } from 'k6';
import { runApplicationLifecycle } from './application-lifecycle.js';
import { environments, defaultEnv } from '../config/environments.js';

const TARGET = __ENV.TARGET || defaultEnv;
const env    = environments[TARGET];

export const options = {
  scenarios: {
    calibrate: {
      executor:    'shared-iterations',
      vus:         10,
      iterations:  1000,
      maxDuration: '10m',
      tags:        { scenario: 'main' },
    },
  },
  thresholds: {
    'transaction_success': ['rate>0.99'],
  },
};

export default function () {
  runApplicationLifecycle(env, __ITER);
  sleep(1); // 1 s think time — lets the pod breathe between iterations
}

export function handleSummary(data) {
  const throughput = data.metrics['iterations']
    ? (data.metrics['iterations'].values.count /
       (data.state.testRunDurationMs / 1000)).toFixed(2)
    : 'N/A';

  const est100k = throughput !== 'N/A'
    ? `${(100000 / parseFloat(throughput) / 3600).toFixed(1)} hours`
    : 'N/A';

  console.log('\n=== CALIBRATION RESULTS ===');
  console.log(`Throughput           : ${throughput} applications/sec`);
  console.log(`Estimated 100K time  : ${est100k}`);
  console.log('===========================\n');

  return { stdout: '\n' };
}
