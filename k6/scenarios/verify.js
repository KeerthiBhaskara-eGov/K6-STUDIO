// scenarios/verify.js
// After seeding, run this to confirm applications actually exist in the database.
// Calls the search/list API and checks the total count returned.
//
// Usage: ./scripts/run-test.sh uat verify
// Or with a custom expected count:
//   k6 run --env TARGET=uat --env EXPECTED_MIN=100000 k6/scenarios/verify.js

import http from 'k6/http';
import { check } from 'k6';
import { getAuthToken } from '../helpers/auth.js';
import { environments, defaultEnv } from '../config/environments.js';

const TARGET      = __ENV.TARGET       || defaultEnv;
const EXPECTED    = parseInt(__ENV.EXPECTED_MIN || '1', 10);
const env         = environments[TARGET];

// Static user info (same as lifecycle)
const USER_INFO = {
  id: 121041,
  uuid: 'ff1381dd-f8ad-41f5-ac73-24ebc0130cf6',
  userName: 'STUDIOUAT',
  name: 'STUDIOUAT',
  mobileNumber: '8765456787',
  emailId: 'Studio@gmail.com',
  locale: null,
  type: 'EMPLOYEE',
  roles: [
    { name: 'STUDIO_EMPLOYEE', code: 'STUDIO_EMPLOYEE', tenantId: 'st' },
  ],
  active: true,
  tenantId: 'st',
  permanentCity: 'st Corporation',
};

export const options = {
  scenarios: {
    verify: {
      executor:   'shared-iterations',
      vus:        1,
      iterations: 1,
    },
  },
  thresholds: {
    'http_req_failed': ['rate==0'],
    'checks':          ['rate==1'],
  },
};

export default function () {
  const token = getAuthToken(env, '1');
  if (!token) {
    console.error('[verify] Could not obtain auth token');
    return;
  }

  // ── Search: count all applications for this service ─────────────────────────
  const searchUrl = `${env.baseUrl}/public-service/v1/application/_search`;

  const searchPayload = {
    tenantId:        env.tenantId,
    businessService: 'Service_dd4j1fu',
    module:          'Module_844q56h',
    limit:           1,      // we only need the totalCount, not all records
    offset:          0,
  };

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Accept':       'application/json, text/plain, */*',
      'x-tenant-id':  env.tenantId,
    },
  };

  // Wrap search payload in RequestInfo
  const body = {
    ...searchPayload,
    RequestInfo: {
      apiId:            'Rainmaker',
      authToken:        token,
      userInfo:         USER_INFO,
      msgId:            `${Date.now()}|en_IN`,
      plainAccessRequest: {},
    },
  };

  const res = http.post(searchUrl, JSON.stringify(body), params);

  console.log(`[verify] Search status: ${res.status}`);

  const ok = check(res, {
    'verify: search status 200':      (r) => r.status === 200,
    'verify: response has body':      (r) => r.body && r.body.length > 0,
  });

  if (!ok) {
    console.error(`[verify] Search failed: ${res.status} — ${res.body}`);
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(res.body);
  } catch (e) {
    console.error(`[verify] Could not parse response: ${res.body.slice(0, 300)}`);
    return;
  }

  // totalCount is typically in the root or inside a pagination block
  const totalCount =
    parsed.totalCount ||
    parsed.pagination?.totalCount ||
    parsed.Applications?.length ||
    0;

  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║      APPLICATION VERIFICATION RESULTS       ║');
  console.log('╠══════════════════════════════════════════════╣');
  console.log(`║  Tenant          : ${env.tenantId.padEnd(26)}║`);
  console.log(`║  Business Service: Service_dd4j1fu          ║`);
  console.log(`║  Applications in DB : ${String(totalCount).padEnd(23)}║`);
  console.log(`║  Expected minimum   : ${String(EXPECTED).padEnd(23)}║`);

  const countOk = check({ totalCount }, {
    [`verify: DB has at least ${EXPECTED} applications`]: (v) => v.totalCount >= EXPECTED,
  });

  if (countOk) {
    console.log(`║  ✅ COUNT CHECK: PASSED                      ║`);
  } else {
    console.log(`║  ❌ COUNT CHECK: FAILED (only ${totalCount} found)`.padEnd(47) + '║');
  }

  console.log('╚══════════════════════════════════════════════╝\n');

  // Also print raw response for inspection
  console.log('[verify] Raw response snippet:');
  console.log(res.body.slice(0, 500));
}
