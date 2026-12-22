#!/bin/bash
# Bouwt en test de app op één bestemming; toont alleen fouten, waarschuwingen en uitslagen.
# Gebruik: ./test.sh 'platform=macOS' [extra opties voor xcodebuild]
set -o pipefail
cd "$(dirname "$0")"
xcodebuild test -project Aantekeningen.xcodeproj -scheme Aantekeningen -derivedDataPath build \
  -test-timeouts-enabled YES -default-test-execution-time-allowance 60 -maximum-test-execution-time-allowance 60 \
  -destination "$@" 2>&1 |
  grep --line-buffered -vE 'Aantekeningen\[|not stripping|Metadata extraction skipped' |
  grep --line-buffered -E 'error:|warning:|Test Case|TIJD|Executed|\*\*|exceeded'
