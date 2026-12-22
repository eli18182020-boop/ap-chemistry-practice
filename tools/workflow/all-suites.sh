#!/bin/bash
# all-suites.sh <copy> <base port> <out dir>: 14 suites on site/ in four streams, then the lesson suites on dist/
X=/tmp/claude-0/s/014333590286/scratchpad; export APP=$1; B=$2; O=$3; mkdir -p $O; rm -f $O/*
( SUITES="e2e-tabs e2e-class e2e2" bash $X/run-suites.sh site $((B+1)) > $O/a 2>&1 ) &
( SUITES="e2e-cloud e2e-learn e2e3" bash $X/run-suites.sh site $((B+2)) > $O/b 2>&1 ) &
( SUITES="e2e-review e2e-figs-phone e2e-classfrq e2e-track" bash $X/run-suites.sh site $((B+3)) > $O/c 2>&1 ) &
( SUITES="e2e-dialogs e2e-quick e2e e2e-classmcq" bash $X/run-suites.sh site $((B+4)) > $O/d 2>&1 ) &
wait
( SUITES="e2e-learn e2e-class e2e-track e2e2" bash $X/run-suites.sh dist $((B+5)) > $O/e 2>&1 ) &
( SUITES="e2e-review e2e3" bash $X/run-suites.sh dist $((B+6)) > $O/f 2>&1 ) &
( SUITES="e2e-figs-phone" bash $X/run-suites.sh dist $((B+7)) > $O/g 2>&1 ) &
( SUITES="e2e-quick e2e" bash $X/run-suites.sh dist $((B+8)) > $O/h 2>&1 ) &
wait
echo "site"; cat $O/[a-d]; echo "dist"; cat $O/[e-h]
