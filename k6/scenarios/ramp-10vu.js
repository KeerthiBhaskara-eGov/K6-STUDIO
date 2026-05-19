// scenarios/ramp-10vu.js
// Warmup (2 VU, 2 min) → ramp to 10 VUs → steady 5 min → ramp down
// Moderate load measurement.
// Usage: ./scripts/run-test.sh uat ramp-10vu

import { sleep } from 'k6';
import { runApplicationLifecycle } from './application-lifecycle.js';
import { environments, defaultEnv } from '../config/environments.js';
import { thresholds } from '../config/thresholds.js';

const TARGET = __ENV.TARGET || defaultEnv;
const env    = environments[TARGET];

export const options = {
  scenarios: {
    warmup: {
      executor:  'constant-vus',
      vus:       2,
      duration:  '2m',
      tags:      { scenario: 'warmup' },
    },
    main: {
      executor:  'ramping-vus',
      startVUs:  0,
      startTime: '2m',
      stages: [
        { duration: '2m', target: 10 },
        { duration: '5m', target: 10 },
        { duration: '1m', target: 0  },
      ],
      tags: { scenario: 'main' },
    },
  },
  thresholds,
};

export default function () {
  runApplicationLifecycle(env, __ITER);
  sleep(Math.random() * 2 + 1);
}
