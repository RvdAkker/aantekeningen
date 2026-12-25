#!/bin/bash
# Bouwt de app voor deze Mac, zet hem in Programma's en start hem. Kan zonder Apple-account: de app is dan
# ondertekend voor alleen deze Mac en verloopt niet. Nog een keer draaien = bijwerken; je notities blijven staan.
# Gebruik: ./zet-op-mac.sh [andere map dan /Applications]
set -euo pipefail
cd "$(dirname "$0")"
app="${1:-/Applications}/Aantekeningen.app"
id=io.github.rvdakker.aantekeningen

if ! xcodebuild -version >/dev/null 2>&1; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer # alleen de opdrachtregeltools gekozen
  xcodebuild -version >/dev/null 2>&1 || { echo "Xcode ontbreekt of is nog nooit geopend. Installeer het (gratis) uit de App Store, open het één keer en probeer het opnieuw."; exit 1; }
fi
# Nooit een andere app met dezelfde naam overschrijven, zoals de webapp in het Dock.
if [ -e "$app" ] && [ "$(defaults read "$app/Contents/Info" CFBundleIdentifier 2>/dev/null)" != "$id" ]; then
  echo "Er staat al een andere app op $app; die laat ik staan. Hernoem hem en probeer het opnieuw."
  exit 1
fi

echo "Bouwen; dat duurt een paar minuten…"
mkdir -p build
if ! xcodebuild build -project Aantekeningen.xcodeproj -scheme Aantekeningen -configuration Release \
  -destination "platform=macOS,arch=$(uname -m)" -derivedDataPath build \
  ONLY_ACTIVE_ARCH=YES CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- >build/zet-op-mac.log 2>&1; then
  grep -E 'error:' build/zet-op-mac.log | sort -u || tail -20 build/zet-op-mac.log
  echo "Bouwen lukt niet. Alles staat in $PWD/build/zet-op-mac.log"
  exit 1
fi

pkill -f "$app/Contents/MacOS/" && sleep 1 || true
rm -rf "$app"
ditto build/Build/Products/Release/Aantekeningen.app "$app"
open "$app"
echo "Klaar: $app"
