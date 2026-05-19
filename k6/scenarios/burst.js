// scenarios/burst.js
// Instant jump to N VUs, hold for duration — used to find the VU ceiling.
// Configurable via environment variables.
//
// Usage:
//   k6 run --env TARGET=uat --env VUS=100 --env DUR=2m k6/scenarios/burst.js
//   ./scripts/run-test.sh uat burst

import { sleep } from 'k6';
import { runApplicationLifecycle } from './application-lifecycle.js';
import { environments, defaultEnv } from '../config/environments.js';
import { thresholds } from '../config/thresholds.js';

const TARGET = __ENV.TARGET || defaultEnv;
const env    = environments[TARGET];
const VUS    = parseInt(__ENV.VUS  || '50',  10);
const DUR    = __ENV.DUR  || '3m';

export const options = {
  scenarios: {
    main: {
      executor:  'constant-vus',
      vus:       VUS,
      duration:  DUR,
      tags:      { scenario: 'main' },
    },
  },
  thresholds,
};

export default function () {
  runApplicationLifecycle(env, __ITER);
  sleep(Math.random() * 2 + 1);
}
