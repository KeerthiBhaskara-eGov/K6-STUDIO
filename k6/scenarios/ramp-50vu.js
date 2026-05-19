// scenarios/ramp-50vu.js
// Warmup (5 VU, 2 min) → ramp to 50 VUs → steady 5 min → ramp down
// Heavy load / stress testing.
// Usage: ./scripts/run-test.sh uat ramp-50vu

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
      vus:       5,
      duration:  '2m',
      tags:      { scenario: 'warmup' },
    },
    main: {
      executor:  'ramping-vus',
      startVUs:  0,
      startTime: '2m',
      stages: [
        { duration: '3m', target: 50 },
        { duration: '5m', target: 50 },
        { duration: '2m', target: 0  },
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
