// helpers/public-service.js
// API helpers for the Public Service (Studio) application endpoint.
// Mirrors pgr.js from the PGR load-test repo but targets the Studio service.

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import { clearAuthToken } from './auth.js';

// Error codes the gateway returns when the backend pod is down or restarting.
// These are transient — safe to retry with backoff.
const RETRYABLE_CODES = new Set([
  'PrematureCloseException',
  'AnnotatedConnectException',
  'ConnectTimeoutException',
  'EncoderException',
  'IllegalReferenceCountException',
  'SocketException',
]);

const MAX_RETRIES   = 3;
const BASE_BACKOFF  = 2; // seconds; doubles each attempt (2 → 4 → 8)

function isRetryable(res) {
  if (res.status !== 500) return false;
  try {
    const errors = JSON.parse(res.body).Errors || [];
    return errors.some(e => RETRYABLE_CODES.has(e.code));
  } catch { return false; }
}

// ─── Custom Metrics ────────────────────────────────────────────────────────────
export const createDuration  = new Trend('ps_create_duration',  true);
export const createSuccess   = new Counter('ps_create_success');
export const createFailure   = new Counter('ps_create_failure');

// ─── Patient name pool (rotated by VU so data is diverse) ─────────────────────
const PATIENT_NAMES = [
  'SURI', 'ARJUN', 'PRIYA', 'MEENA', 'RAVI', 'DEEPA', 'KIRAN', 'ANITA',
  'SURESH', 'LAKSHMI', 'VIJAY', 'REKHA', 'MOHAN', 'SUNITA', 'RAJESH',
  'KAVITA', 'ANIL', 'POOJA', 'VINOD', 'GEETA',
];

const DIAGNOSES = [
  'Malaria', 'Typhoid', 'Dengue', 'Hypertension', 'Diabetes', 'Fracture',
  'Appendicitis', 'Pneumonia', 'Asthma', 'Fever',
];

const GENDERS = ['MALE', 'FEMALE'];

// Boundary codes (rotated to spread data across localities)
const BOUNDARY_CODES = [
  'KANO_NI_01_44_10_11_01_KOFAR_FADA_KAN_08',
  'KANO_NI_01_44_10_11_01_KOFAR_FADA_KAN_09',
  'KANO_NI_01_44_10_11_01_KOFAR_FADA_KAN_10',
];

/**
 * Build the application creation payload from the captured curl.
 *
 * @param {object}  opts
 * @param {string}  opts.token        - Bearer token
 * @param {object}  opts.userInfo     - Logged-in user object
 * @param {string}  opts.tenantId     - e.g. 'st'
 * @param {string}  opts.serviceCode  - Full service code string
 * @param {string}  opts.module       - Module name
 * @param {string}  opts.businessService - Business service name
 * @param {number}  opts.vuId         - VU number (used for data rotation)
 * @param {number}  opts.iteration    - Iteration counter (used for data rotation)
 * @returns {object} Parsed JSON response body, or null on failure
 */
export function createApplication(opts) {
  const {
    baseUrl, token, userInfo, tenantId,
    serviceCode, module: moduleName, businessService,
    vuId, iteration,
  } = opts;

  const idx          = (vuId + iteration) % PATIENT_NAMES.length;
  const patientName  = PATIENT_NAMES[idx];
  const diagnosis    = DIAGNOSES[idx % DIAGNOSES.length];
  const gender       = GENDERS[idx % GENDERS.length];
  const boundaryCode = BOUNDARY_CODES[idx % BOUNDARY_CODES.length];
  const patientId    = `PAT${vuId}ITER${iteration}`;
  // Admission date: today (ISO date string)
  const today = new Date().toISOString().split('T')[0];

  const payload = {
    Application: {
      tenantId,
      module: moduleName,
      businessService,
      serviceCode,
      status: 'ACTIVE',
      channel: 'counter',
      reference: null,
      workflowStatus: 'applied',
      serviceDetails: {
        PatientDetails: {
          Patientname: patientName,
          Patientage: 20 + (idx % 60),      // ages 20–79
          Admitteddate: today,
          Patientid: patientId,
          Additionaldetails: diagnosis,
        },
      },
      applicants: [
        {
          type: 'individual',
          active: true,
          prefix: '91',
          additionalFields: {
            schema: null,
            version: null,
            fields: [
              { key: 'email',  value: `loadtest_vu${vuId}@example.com` },
              { key: 'gender', value: gender },
            ],
          },
          name: `LoadTestUser_${vuId}`,
          mobileNumber: 9000000000 + vuId,
          emailId: `loadtest_vu${vuId}@example.com`,
        },
      ],
      address: {
        tenantId,
        latitude: 20.521763,
        longitude: 79.751953,
        addressNumber: `${vuId}`,
        addressLine1: `Test Address ${vuId}`,
        addressLine2: '',
        landmark: '',
        city: '',
        pincode: '987654',
        hierarchyType: 'ADMIN',
        boundarylevel: 'VILLAGE',
        boundarycode: boundaryCode,
        additionalFields: { schema: null, version: null, fields: [] },
      },
      documents: [],           // no file uploads in load test
      additionalDetails: {
        ref1: `load-test-vu${vuId}-iter${iteration}`,
      },
      Workflow: {
        action: 'ACTION_2',
        comment: '',
        assignees: [],
        businessService: `${moduleName}.${businessService}`,
      },
    },
    RequestInfo: {
      apiId: 'Rainmaker',
      authToken: token,
      userInfo,
      msgId: `${Date.now()}|en_IN`,
      plainAccessRequest: {},
    },
  };

  const url = `${baseUrl}/public-service/v1/application/${serviceCode}`;

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/plain, */*',
      'x-tenant-id': tenantId,
    },
    tags: { name: 'ps_create' },
  };

  const totalStart = Date.now();
  let res;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const wait = BASE_BACKOFF * Math.pow(2, attempt - 1);
      console.warn(`[ps] VU ${vuId} iter ${iteration}: transient error — retrying in ${wait}s (attempt ${attempt}/${MAX_RETRIES})`);
      sleep(wait);
    }
    res = http.post(url, JSON.stringify(payload), params);
    if (!isRetryable(res)) break;
  }

  createDuration.add(Date.now() - totalStart);

  // Handle 401 — invalidate cached token
  if (res.status === 401) {
    clearAuthToken(String(vuId));
    createFailure.add(1);
    console.warn(`[ps] VU ${vuId}: 401 on create — token invalidated`);
    return null;
  }

  const ok = check(res, {
    'create: status 200 or 201': (r) => r.status === 200 || r.status === 201,
    'create: has applicationNumber': (r) => {
      try {
        const body = JSON.parse(r.body);
        return !!(body.Application && body.Application.applicationNumber);
      } catch { return false; }
    },
  });

  if (ok) {
    createSuccess.add(1);
    return JSON.parse(res.body);
  } else {
    createFailure.add(1);
    console.error(`[ps] VU ${vuId} iter ${iteration}: create failed — ${res.status} ${res.body.slice(0, 200)}`);
    return null;
  }
}
