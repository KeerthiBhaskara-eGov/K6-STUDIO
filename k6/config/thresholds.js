// Pass/fail thresholds for all scenarios
// Scoped to the 'main' scenario group so warmup data doesn't affect results

export const thresholds = {
  // Full application lifecycle duration (includes think time)
  'transaction_duration{scenario:main}': [
    { threshold: 'p(95)<15000', abortOnFail: false },
    { threshold: 'p(99)<25000', abortOnFail: false },
  ],

  // Per-application success rate
  'transaction_success{scenario:main}': [
    { threshold: 'rate>0.95', abortOnFail: false },
  ],

  // Raw HTTP call failure rate (network / 5xx errors)
  'http_req_failed{scenario:main}': [
    { threshold: 'rate<0.01', abortOnFail: false },
  ],

  // Server latency (excludes think time)
  'http_req_duration{scenario:main}': [
    { threshold: 'p(95)<60000', abortOnFail: false },
    { threshold: 'p(99)<90000', abortOnFail: false },
  ],
};
