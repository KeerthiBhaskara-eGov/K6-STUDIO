#!/usr/bin/env bash
# scripts/run-matrix.sh
# Run a defined matrix of scenario × target combinations.
# Results saved to results/<target>/<scenario>/<timestamp>.json
#
# Usage: ./scripts/run-matrix.sh

set -euo pipefail

TARGETS=("uat")
SCENARIOS=("smoke" "ramp-2vu" "ramp-10vu" "ramp-50vu")

PASS=0
FAIL=0

for TARGET in "${TARGETS[@]}"; do
  for SCENARIO in "${SCENARIOS[@]}"; do
    echo ""
    echo "▶  Running ${TARGET} / ${SCENARIO} ..."
    if ./scripts/run-test.sh "${TARGET}" "${SCENARIO}"; then
      echo "✅  ${TARGET}/${SCENARIO} passed"
      ((PASS++))
    else
      echo "❌  ${TARGET}/${SCENARIO} FAILED"
      ((FAIL++))
    fi
  done
done

echo ""
echo "═══════════════════════════════"
echo "Matrix complete: ${PASS} passed, ${FAIL} failed"
echo "═══════════════════════════════"
[[ $FAIL -eq 0 ]] && exit 0 || exit 1
