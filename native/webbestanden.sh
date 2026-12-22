#!/bin/sh
# Bouwstap in Xcode: zet de webbestanden uit de hoofdmap in de app. De lijst komt uit BESTANDEN in sw.js,
# dus een nieuw bestand hoeft maar op één plek te worden toegevoegd.
set -eu
cd "$SRCROOT/.."
doel="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/web"
rm -rf "$doel"
sed -n 's/^const BESTANDEN = \[\(.*\)\];.*/\1/p' sw.js | tr -d '" ' | tr ',' '\n' | grep -v '^\./$' | while read -r bestand; do
  mkdir -p "$doel/$(dirname "$bestand")"
  cp "$bestand" "$doel/$bestand"
done
cp native/brug.js "$doel/brug.js"
test -f "$doel/index.html"
