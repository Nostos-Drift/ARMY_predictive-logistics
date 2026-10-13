#!/usr/bin/env bash
# Tactical Predictive Logistics System - Bash Smoke Test Runner
set -e

BASE_URL="${1:-http://localhost:8001}"

echo "======================================================================"
echo "   TACTICAL PREDICTIVE LOGISTICS - SMOKE TEST RUNNER"
echo "   Target Base URL: $BASE_URL"
echo "======================================================================"

python scripts/smoke_test.py --base-url "$BASE_URL"
