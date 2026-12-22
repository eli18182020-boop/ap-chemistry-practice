#!/bin/bash
cd ${APP:-/home/user/apchem-final}
ROOTDIR=${1:-site}; PORT=${2:-8797}
node tests/browser/serve.mjs $PWD/$ROOTDIR $PORT > /tmp/claude-0/s/014333590286/scratchpad/serve-$PORT.log 2>&1 &
SP=$!
sleep 1
for s in ${SUITES:-e2e e2e2 e2e3 e2e-class e2e-tabs e2e-learn e2e-quick e2e-track e2e-review e2e-classfrq e2e-classmcq e2e-dialogs e2e-cloud e2e-figs-phone}; do
  start=$(date +%s)
  E2E_URL=http://127.0.0.1:$PORT/ node tests/browser/$s.mjs > /tmp/claude-0/s/014333590286/scratchpad/suite-$ROOTDIR-$s.log 2>&1
  code=$?
  echo "$s exit=$code ok=$(grep -c '^ok' /tmp/claude-0/s/014333590286/scratchpad/suite-$ROOTDIR-$s.log) FAIL=$(grep -c 'FAIL' /tmp/claude-0/s/014333590286/scratchpad/suite-$ROOTDIR-$s.log) $(( $(date +%s)-start ))s | $(tail -1 /tmp/claude-0/s/014333590286/scratchpad/suite-$ROOTDIR-$s.log)"
done
kill $SP
