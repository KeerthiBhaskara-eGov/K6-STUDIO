// scenarios/ramp-2vu.js
// Warmup (1 VU, 2 min) → ramp to 2 VUs → steady 5 min → ramp down
// Baseline steady-state measurement at minimal load.
// Usage: ./scripts/run-test.sh uat ramp-2vu

import { sleep } from 'k6';
import { runApplicationLifecycle } from './application-lifecycle.js';
import { environments, defaultEnv } from '../config/environments.js';
import { thresholds } from '../config/thresholds.js';

const TARGET = __ENV.TARGET || defaultEnv;
const env    = environments[TARGET];

export const options = {
  scenarios: {
    warmup: {
      executor:    'constant-vus',
      vus:         1,
      duration:    '2m',
      tags:        { scenario: 'warmup' },
    },
    main: {
      executor:    'ramping-vus',
      startVUs:    0,
      startTime:   '2m',                       // starts after warmup
      stages: [
        { duration: '2m', target: 2 },          // ramp up
        { duration: '5m', target: 2 },          // hold
        { duration: '1m', target: 0 },          // ramp down
      ],
      tags: { scenario: 'main' },
    },
  },
  thresholds,
};

export default function () {
  runApplicationLifecycle(env, __ITER);
  sleep(Math.random() * 2 + 1);               // 1-3 s think time
}
