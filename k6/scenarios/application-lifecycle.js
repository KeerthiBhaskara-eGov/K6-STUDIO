// scenarios/application-lifecycle.js
// Shared lifecycle logic executed by every VU in every scenario.
// Mirrors pgr-lifecycle.js from the PGR repo.
//
// Lifecycle:  LOGIN → CREATE APPLICATION
// (Extend with UPDATE / SEARCH steps when those endpoints are available.)

import { group, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';
import { getAuthToken } from '../helpers/auth.js';
import { createApplication } from '../helpers/public-service.js';

// ─── Lifecycle-level metrics ───────────────────────────────────────────────────
export const transactionDuration = new Trend('transaction_duration', true);
export const transactionSuccess  = new Rate('transaction_success');

// Static user info matching the captured curl (kept so tokens are valid)
// In a full multi-user setup this would be loaded from a shared array.
const STATIC_USER_INFO = {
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
    { name: 'Studio Designer',  code: 'STUDIO_DESIGNER',  tenantId: 'st' },
    { name: 'STUDIO ADMIN',     code: 'STUDIO_ADMIN',     tenantId: 'st' },
    { name: 'HRMS Admin',       code: 'HRMS_ADMIN',       tenantId: 'st' },
  ],
  active: true,
  tenantId: 'st',
  permanentCity: 'st Corporation',
};

/**
 * Run one full application lifecycle for a single VU iteration.
 *
 * @param {object} env        - Environment config from environments.js
 * @param {number} iteration  - Current iteration index (for data rotation)
 */
export function runApplicationLifecycle(env, iteration) {
  const vuId     = __VU;
  const vuKey    = String(vuId);
  const start    = Date.now();
  let   success  = false;

  group('application_lifecycle', () => {

    // ── Step 1: Authenticate ──────────────────────────────────────────────────
    let token;
    group('login', () => {
      token = getAuthToken(env, vuKey);
    });

    if (!token) {
      console.error(`[lifecycle] VU ${vuId}: could not obtain token — skipping iteration`);
      transactionSuccess.add(false);
      return;
    }

    // ── Step 2: Create Application ────────────────────────────────────────────
    let createResult;
    group('create_application', () => {
      createResult = createApplication({
        baseUrl:         env.baseUrl,
        token,
        userInfo:        STATIC_USER_INFO,
        tenantId:        env.tenantId,
        serviceCode:     'module_844q56h-service_dd4j1fu-svc-2026-04-22-022305',
        module:          'Module_844q56h',
        businessService: 'Service_dd4j1fu',
        vuId,
        iteration,
      });
    });

    if (!createResult) {
      transactionSuccess.add(false);
      return;
    }

    // ── (Future steps: UPDATE, SEARCH, etc.) ─────────────────────────────────
    // group('update_application', () => { ... });
    // group('search_application', () => { ... });

    success = true;
    transactionSuccess.add(true);
  });

  transactionDuration.add(Date.now() - start);
  return success;
}
