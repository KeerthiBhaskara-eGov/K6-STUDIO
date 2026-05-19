# Public Service Load Tests

k6-based load tests for the DIGIT Studio **Public Service** application endpoint,
targeting `https://unified-uat.digit.org`.

Follows the same structure and conventions as the [PGR load-test repo](https://github.com/subhashini-egov/PGR-load-tests).

---

## Quick Start

### 1. Install k6

```bash
# macOS
brew install k6

# Linux
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
  --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] \
  https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
```

### 2. Configure environment

```bash
cp k6/config/environments.js.example k6/config/environments.js
# Edit environments.js — the UAT values are pre-filled from the captured curl
```

### 3. Run smoke test (validates everything works)

```bash
./scripts/run-test.sh uat smoke
```

### 4. Run a real test

```bash
./scripts/run-test.sh uat ramp-10vu
```

---

## Repository Structure

```
public-service-load-tests/
├── k6/
│   ├── config/
│   │   ├── environments.js.example   # Target URLs and credentials (copy → environments.js)
│   │   └── thresholds.js             # Pass/fail thresholds
│   ├── helpers/
│   │   ├── auth.js                   # OAuth login and token caching per-VU
│   │   └── public-service.js         # Application CREATE API helper
│   └── scenarios/
│       ├── smoke.js                  # 1 VU, 1 iteration — validation
│       ├── ramp-2vu.js               # Warmup + ramp to 2 VUs
│       ├── ramp-10vu.js              # Warmup + ramp to 10 VUs
│       ├── ramp-50vu.js              # Warmup + ramp to 50 VUs
│       ├── burst.js                  # Constant VUs — find ceiling (configurable)
│       ├── seed-100k.js              # 100K iterations for DB population
│       ├── seed-calibrate.js         # 1K iterations for quick throughput check
│       └── application-lifecycle.js  # Shared lifecycle logic (LOGIN → CREATE)
├── scripts/
│   ├── run-test.sh                   # Run a single scenario
│   └── run-matrix.sh                 # Run full scenario matrix
└── results/                          # Test output (gitignored)
```

---

## Test Scenarios

| Scenario | VUs | Duration | Purpose |
|---|---|---|---|
| `smoke` | 1 | ~30s | Validate scripts work |
| `ramp-2vu` | 2 | ~10 min | Baseline steady-state |
| `ramp-10vu` | 10 | ~10 min | Moderate load |
| `ramp-50vu` | 50 | ~12 min | Heavy load / stress |
| `burst` | configurable | configurable | Find VU ceiling |
| `seed-calibrate` | 50 | ~2 min | Quick throughput check |
| `seed-100k` | 50 | ~2.4 hrs | Populate DB with 100K applications |

---

## Creating 100K Applications

Run the calibration first to confirm throughput:

```bash
./scripts/run-test.sh uat seed-calibrate
```

Then run the full seed:

```bash
./scripts/run-test.sh uat seed-100k
```

At ~11–12 applications/sec (50 VUs), 100K applications take approximately **2.4 hours**.

---

## API Details

### Authentication

`POST /user/oauth/token` — Resource Owner Password flow

```
username=STUDIOUAT&password=eGov@123&userType=EMPLOYEE&tenantId=st&grant_type=password
```

### Create Application

`POST /public-service/v1/application/{serviceCode}`

Service code: `module_844q56h-service_dd4j1fu-svc-2026-04-22-022305`
Module: `Module_844q56h`
Business Service: `Service_dd4j1fu`

---

## Thresholds

| Metric | Threshold |
|---|---|
| `transaction_duration` p95 | < 15s |
| `transaction_duration` p99 | < 25s |
| `transaction_success` rate | > 95% |
| `http_req_failed` rate | < 1% |
| `http_req_duration` p95 | < 5s |
| `http_req_duration` p99 | < 10s |
