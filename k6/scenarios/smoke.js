// scenarios/smoke.js
// 1 VU, 1 iteration — run this first to validate the script and environment.
// Usage: ./scripts/run-test.sh uat smoke

import { runApplicationLifecycle } from './application-lifecycle.js';
import { environments, defaultEnv } from '../config/environments.js';

const TARGET = __ENV.TARGET || defaultEnv;
const env    = environments[TARGET];

export const options = {
  scenarios: {
    smoke: {
      executor:    'shared-iterations',
      vus:         1,
      iterations:  1,
      maxDuration: '2m',
    },
  },
  thresholds: {
    'http_req_failed': ['rate<0.01'],
    'transaction_success': ['rate==1'],
  },
};

export default function () {
  runApplicationLifecycle(env, __ITER);
}
