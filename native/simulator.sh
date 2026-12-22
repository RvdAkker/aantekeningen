#!/bin/bash
# Het id van een beschikbare simulator (iPhone of iPad) met de nieuwste iOS op deze Mac.
xcrun simctl list devices available -j | python3 -c '
import json, sys
lijst = json.load(sys.stdin)["devices"]
versie = lambda r: [int(d) for d in r.rsplit("iOS-", 1)[1].split("-")]
print([d["udid"] for r in sorted((r for r in lijst if "iOS-" in r), key=versie) for d in lijst[r] if d["name"].startswith(sys.argv[1])][-1])' "$1"
