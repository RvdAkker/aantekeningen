# Aantekeningen als echte app

Een dunne schil in Swift om dezelfde webapp, voor iPhone, iPad en Mac. De webbestanden in de hoofdmap blijven de enige bron: een wijziging daar komt bij de volgende build ook in de app. De webapp op GitHub Pages blijft gewoon werken.

Waarom geen herbouw in Swift: de editor, de boodschappenlijst en de acties werken al. Alleen wat een webapp niet mag, zit in de schil.

## Wat nu op de achtergrond gaat

Na het één keer kiezen van de kluismap (Instellingen › Op de achtergrond naar Obsidian):

| Actie | iPhone en iPad | Mac |
|---|---|---|
| 📥 inbox, 💡 📄 6️⃣ 📣 🎁 | rechtstreeks in de kluis | rechtstreeks in de kluis |
| ❤️ 🟠 ⛔️ dagnotitie | rechtstreeks, als de dagnotitie van vandaag al bestaat; anders opent Obsidian (die maakt hem met het template) | idem, maar Obsidian blijft op de achtergrond |
| 📚 boeken | rechtstreeks in de boeknotitie | rechtstreeks in de boeknotitie |
| Templates zonder vragen (📞 💬 🐔 ⬇️ 👊 💪 👍 📍 💭, comedy) | Obsidian opent, zoals nu | Obsidian voert het uit zonder naar voren te komen (nog te testen op de Mac) |
| Templates met vragen (✅ en de rest) | Obsidian opent, zoals nu | Obsidian opent, zoals nu |

Lukt het schrijven niet, dan staat de notitie weer in de inbox, met een melding. Een boek dat niet meer in de kluis staat, geeft nu een melding in plaats van een nieuw, leeg bestand.

**Obsidian Sync of iCloud.** De app schrijft in de kluismap op het toestel zelf. Staat de kluis in iCloud, dan gaat het bestand vanzelf door naar de andere apparaten. Met Obsidian Sync gebeurt dat pas als Obsidian op dat toestel open is geweest, want Sync werkt niet op de achtergrond.

**⌘H op de Mac** arceert meteen; "Verberg Aantekeningen" staat daarom niet in het menu.

## Op je eigen toestel zetten

1. Open `native/Aantekeningen.xcodeproj` in Xcode (16 of nieuwer).
2. Kies bij *Signing & Capabilities* je eigen team. Zet dat niet in GitHub: de repo is openbaar.
3. Kies je iPhone, iPad of *My Mac* en druk op Run. Herhaal dit per apparaat.
4. In de webapp: Instellingen › Reservekopie › Exporteren. In de nieuwe app: Importeren. Haal de oude app pas weg als alles er staat.
5. In de nieuwe app: Instellingen › Kluismap kiezen, op elk apparaat één keer. Op iPhone en iPad staat de kluis in Bestanden, onder *Op mijn iPhone/iPad › Obsidian* of *iCloud Drive › Obsidian*.

Met een gratis Apple-account werkt dit ook, maar dan verloopt de app na 7 dagen en moet hij opnieuw vanuit Xcode worden gezet. Dagelijks gebruik en iCloud vragen het Apple Developer Program (99 dollar per jaar, in Nederland in euro's).

## Hoe het in elkaar zit

- `../doorzetten.js`: maakt van een actie een opdracht, en voert die uit als URI of rechtstreeks in de kluis. Zonder scherm, dus los te testen.
- `brug.js`: staat als eerste in de pagina en geeft app.js `window.aantekeningenApp`. In de webapp bestaat dat niet; zo weet app.js waar hij draait.
- `Brug.swift`: beantwoordt de pagina (lezen, schrijven, openen, map kiezen, bestand bewaren).
- `Kluis.swift`: de gekozen map. Wijzigt een bestand alleen als het sinds het lezen niet is veranderd, en laat de aanmaakdatum staan.
- `Opslag.swift`: elke `klad.*`-sleutel ook als bestand in de app. Dat is de baas bij het opstarten, omdat iOS de browseropslag van een app mag wissen.
- `WebBestanden.swift`, `webbestanden.sh`: de webbestanden in de app; de lijst komt uit `BESTANDEN` in `sw.js`.

Testen: `node --test` (hoofdmap) voor de webkant. In Xcode ⌘U voor de rest, of `./test.sh 'platform=macOS'` en `./test.sh "id=$(./simulator.sh iPhone)"`. GitHub Actions (`native.yml`) doet beide bij elke push, op de Mac en in de simulator van iPhone en iPad.

## Volgende stappen

### 1. Taken en andere templates ook op de iPhone op de achtergrond
Templater draait alleen in Obsidian. Voorstel: de app zet de opdracht (dezelfde URI als nu) als bestandje in een wachtrijmap in de kluis. Een kleine plugin in Obsidian voert die uit zodra Obsidian draait, en ruimt het bestandje op. De templates blijven dan zoals ze zijn. Laat maar één apparaat de wachtrij verwerken (bijvoorbeeld de Mac), anders komt een taak dubbel.

Niet doen: de templates nabouwen in de app. Dan moet elke wijziging op twee plekken.

### 2. Notities synchroniseren via iCloud
Nog niet gebouwd: iCloud werkt niet met een gratis account, dus het is nu niet te testen. Ontwerp:

- CloudKit met `CKSyncEngine`, privédatabase, één record per notitie. Alleen inbox en prullenmand; boodschappen, boeken en instellingen blijven per apparaat.
- Lege notities en `klad.huidig` (welke notitie open staat) gaan niet mee, anders verspringt het ene apparaat door het andere.
- Een nieuw veld `gewijzigd` per notitie: bij typen, weggooien en terugzetten. `aangepast` is niet genoeg, want dat verandert niet bij weggooien.
- Definitief verwijderen moet expliciet worden doorgegeven. Afleiden uit "staat niet meer in de lijst" wist notities die het andere apparaat net heeft gemaakt.
- De nieuwste wijziging wint. Is dezelfde notitie op twee apparaten gewijzigd, dan gaat de andere versie naar de prullenmand, niet weg.
- De notitie waarin je typt, wordt niet onder je handen vervangen.

### 3. Daarna, klein
- Leeslijst rechtstreeks uit de kluis lezen; de omweg via het klembord vervalt.
- Tekstherkenning op het toestel zelf (Vision) in plaats van Tesseract van internet: sneller, offline, en geen script van buiten in een pagina die bij de kluis kan.
- Deelmenu en widget om vanuit een andere app iets vast te leggen.
- Icoon opnieuw exporteren op 1024 × 1024; nu is het vergroot vanaf 512.
