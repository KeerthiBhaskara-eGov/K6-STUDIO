#!/usr/bin/env bash
# scripts/run-test.sh
# Run a single k6 scenario and save results to results/
#
# Usage: ./scripts/run-test.sh <target> <scenario> [extra k6 flags]
#
# Examples:
#   ./scripts/run-test.sh uat smoke
#   ./scripts/run-test.sh uat ramp-10vu
#   ./scripts/run-test.sh uat burst --env VUS=100 --env DUR=3m
#   ./scripts/run-test.sh uat seed-100k

set -euo pipefail

TARGET="${1:-uat}"
SCENARIO="${2:-smoke}"
EXTRA_ARGS="${@:3}"

SCRIPT="k6/scenarios/${SCENARIO}.js"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
RESULTS_DIR="results/${TARGET}/${SCENARIO}"
OUTPUT_FILE="${RESULTS_DIR}/${TIMESTAMP}.json"

if [[ ! -f "${SCRIPT}" ]]; then
  echo "❌  Script not found: ${SCRIPT}"
  echo "    Available scenarios:"
  ls k6/scenarios/*.js | xargs -n1 basename | sed 's/.js//' | sed 's/^/      /'
  exit 1
fi

if [[ ! -f "k6/config/environments.js" ]]; then
  echo "❌  k6/config/environments.js not found."
  echo "    Copy k6/config/environments.js.example → k6/config/environments.js and fill in your details."
  exit 1
fi

mkdir -p "${RESULTS_DIR}"

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║  Public Service Load Test                        ║"
echo "╠══════════════════════════════════════════════════╣"
printf "║  Target   : %-36s ║\n" "${TARGET}"
printf "║  Scenario : %-36s ║\n" "${SCENARIO}"
printf "║  Output   : %-36s ║\n" "${OUTPUT_FILE}"
echo "╚══════════════════════════════════════════════════╝"
echo ""

k6 run \
  --env TARGET="${TARGET}" \
  --out json="${OUTPUT_FILE}" \
  ${EXTRA_ARGS} \
  "${SCRIPT}"

echo ""
echo "✅  Results saved to: ${OUTPUT_FILE}"
