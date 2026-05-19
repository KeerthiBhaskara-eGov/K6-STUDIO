# k6 Load Tests

This folder contains the k6 load-testing suite for the Public Service application.

## Purpose

The tests are built to exercise the Public Service API and measure performance under a range of loads, from simple smoke validation to high-volume seeding of test data.

## Structure

- `config/`
  - `environments.js.example` — sample environment configuration; copy to `environments.js`
  - `thresholds.js` — pass/fail thresholds for load test assertions
- `helpers/`
  - `auth.js` — OAuth login and token caching per virtual user
  - `public-service.js` — application creation helper used by scenarios
- `scenarios/`
  - `smoke.js` — 1 VU, 1 iteration to validate script setup
  - `ramp-2vu.js` — ramp to 2 VUs for a light steady-state run
  - `ramp-10vu.js` — ramp to 10 VUs for moderate load
  - `ramp-50vu.js` — ramp to 50 VUs for stress testing
  - `burst.js` — burst-style load test with configurable duration and VUs
  - `seed-calibrate.js` — quick calibration to estimate throughput
  - `seed-100k.js` — bulk run to seed 100,000 application records
  - `application-lifecycle.js` — shared lifecycle logic for login and create operations

## Setup

1. Copy the example environment file:

```bash
cp k6/config/environments.js.example k6/config/environments.js
```

2. Edit `k6/config/environments.js` if needed for your target environment.

3. Install `k6` on your machine.

## Running tests

A helper script is provided from the repository root:

```bash
./scripts/run-test.sh uat smoke
```

Replace `smoke` with any scenario name:

```bash
./scripts/run-test.sh uat ramp-10vu
./scripts/run-test.sh uat seed-100k
```

## Seed test guidance

- Run `seed-calibrate` first to verify throughput.
- Then run `seed-100k` to populate the test environment with 100,000 applications.

## Notes

- Results are saved to `results/`.
- The repo follows the existing load test conventions used by the Public Service suite.
