# Aantekeningen als echte app

Een dunne schil in Swift om dezelfde webapp, voor iPhone, iPad en Mac. De webbestanden in de hoofdmap blijven de enige bron: een wijziging daar komt bij de volgende build ook in de app. De webapp op GitHub Pages blijft gewoon werken.

Waarom geen herbouw in Swift: de editor, de boodschappenlijst en de acties werken al. Alleen wat een webapp niet mag, zit in de schil.

## Wat nu op de achtergrond gaat

Na het één keer kiezen van de kluismap (Instellingen › Op de achtergrond naar Obsidian):

| Actie | iPhone en iPad | Mac |
|---|---|---|
| 📥 inbox, 💡 📄 6️⃣ 📣 🎁 | rechtstreeks in de kluis | rechtstreeks in de kluis |
| Alle acties met een template (taken, comedy, 👤 📗 🎬 📍 💭 …) | rechtstreeks in de kluis | rechtstreeks in de kluis |
| 📚 boeken | rechtstreeks in de boeknotitie | rechtstreeks in de boeknotitie |
| ❤️ 🟠 ⛔️ dagnotitie | rechtstreeks, als de dagnotitie van vandaag al bestaat; anders opent Obsidian (die maakt hem met het template) | idem, maar Obsidian blijft op de achtergrond (nog te testen op de Mac) |

**Templates.** De app leest het Templater-template uit de kluis en voert het zelf uit (`../templater.js`). Er is dus geen kopie van de opmaak: een wijziging in het template werkt meteen. Vragen uit het template krijgen een leeg antwoord; die velden vul je later in Obsidian in. Gebruikt een template iets wat de app niet kent, of staat het er niet, dan opent Obsidian zoals in de webapp. Let bij een nieuw template op `[…].filter(Boolean).join(" - ")` voor een naam die uit antwoorden bestaat, anders blijven er losse streepjes over.

Lukt het schrijven niet, dan staat de notitie weer in de inbox, met een melding. Een boek dat niet meer in de kluis staat, geeft nu een melding in plaats van een nieuw, leeg bestand.

**Obsidian Sync of iCloud.** De app schrijft in de kluismap op het toestel zelf. Staat de kluis in iCloud, dan gaat het bestand vanzelf door naar de andere apparaten. Met Obsidian Sync gebeurt dat pas als Obsidian op dat toestel open is geweest, want Sync werkt niet op de achtergrond.

**⌘H op de Mac** arceert meteen; "Verberg Aantekeningen" staat daarom niet in het menu.

## Siri en Opdrachten

De actie *Notitie toevoegen* zet een notitie in de inbox, zonder de app te openen. Ook als het toestel op slot is of de app dicht is.

- **iPhone en iPad:** werkt zodra de app één keer geopend is. Zeg bijvoorbeeld "Hé Siri, noteer in Aantekeningen"; Siri vraagt dan wat je wilt noteren. Alle zinnen staan in `Aantekeningen/Siri.swift`. De naam van de app moet er van Apple in zitten, en de tekst zelf mag niet in de zin.
- **Mac:** Apple ondersteunt daar geen vaste Siri-zinnen van apps. De actie staat wel in Opdrachten. Maak daar een opdracht met *Notitie toevoegen* en noem hem bijvoorbeeld "Noteer"; dan werkt "Hé Siri, noteer".
- Zo'n eigen opdracht werkt ook op de iPhone, bijvoorbeeld als je de zin korter wilt, voor de actieknop of met gedicteerde tekst.

## Op je eigen toestel zetten

**Alleen de Mac, zonder Apple-account:** `./zet-op-mac.sh` bouwt de app, zet hem in Programma's en start hem. Deze versie verloopt niet. Na een update kan macOS vragen of de app bij zijn eigen gegevens mag, en moet je de kluismap soms opnieuw kiezen.

**Via Xcode, voor alle apparaten:**

1. Open `native/Aantekeningen.xcodeproj` in Xcode (16 of nieuwer).
2. Kies bij *Signing & Capabilities* je eigen team. Zet dat niet in GitHub: de repo is openbaar.
3. Kies je iPhone, iPad of *My Mac* en druk op Run. Herhaal dit per apparaat.
4. In de webapp: Instellingen › Reservekopie › Exporteren. In de nieuwe app: Importeren. Haal de oude app pas weg als alles er staat.
5. In de nieuwe app: Instellingen › Kluismap kiezen, op elk apparaat één keer. Op iPhone en iPad staat de kluis in Bestanden, onder *Op mijn iPhone/iPad › Obsidian* of *iCloud Drive › Obsidian*.

Met een gratis Apple-account werkt dit ook, maar dan verloopt de app na 7 dagen en moet hij opnieuw vanuit Xcode worden gezet. Dagelijks gebruik en iCloud vragen het Apple Developer Program (99 dollar per jaar, in Nederland in euro's).

## Hoe het in elkaar zit

- `../doorzetten.js`: maakt van een actie een opdracht, en voert die uit als URI of rechtstreeks in de kluis. Zonder scherm, dus los te testen.
- `../templater.js`: voert een Templater-template uit zonder Obsidian.
- `brug.js`: staat als eerste in de pagina en geeft app.js `window.aantekeningenApp`. In de webapp bestaat dat niet; zo weet app.js waar hij draait.
- `Brug.swift`: beantwoordt de pagina (lezen, schrijven, openen, map kiezen, bestand bewaren).
- `Kluis.swift`: de gekozen map. Wijzigt een bestand alleen als het sinds het lezen niet is veranderd, en laat de aanmaakdatum staan.
- `Siri.swift`, `Postvak.swift`: de actie voor Siri en Opdrachten. Een nieuwe notitie is een los bestand tot de pagina hem in de inbox heeft gezet en opgeslagen; de pagina blijft de enige die in de notities schrijft.
- `Opslag.swift`: elke `klad.*`-sleutel ook als bestand in de app. Dat is de baas bij het opstarten, omdat iOS de browseropslag van een app mag wissen.
- `WebBestanden.swift`, `webbestanden.sh`: de webbestanden in de app; de lijst komt uit `BESTANDEN` in `sw.js`.

Testen: `node --test` (hoofdmap) voor de webkant. In Xcode ⌘U voor de rest, of `./test.sh 'platform=macOS'` en `./test.sh "id=$(./simulator.sh iPhone)"`. GitHub Actions (`native.yml`) doet beide bij elke push, op de Mac en in de simulator van iPhone en iPad.

## Volgende stappen

### 1. Notities synchroniseren via iCloud
Nog niet gebouwd: iCloud werkt niet met een gratis account, dus het is nu niet te testen. Ontwerp:

- CloudKit met `CKSyncEngine`, privédatabase, één record per notitie. Alleen inbox en prullenmand; boodschappen, boeken en instellingen blijven per apparaat.
- Lege notities en `klad.huidig` (welke notitie open staat) gaan niet mee, anders verspringt het ene apparaat door het andere.
- Een nieuw veld `gewijzigd` per notitie: bij typen, weggooien en terugzetten. `aangepast` is niet genoeg, want dat verandert niet bij weggooien.
- Definitief verwijderen moet expliciet worden doorgegeven. Afleiden uit "staat niet meer in de lijst" wist notities die het andere apparaat net heeft gemaakt.
- De nieuwste wijziging wint. Is dezelfde notitie op twee apparaten gewijzigd, dan gaat de andere versie naar de prullenmand, niet weg.
- De notitie waarin je typt, wordt niet onder je handen vervangen.

### 2. Daarna, klein
- Leeslijst rechtstreeks uit de kluis lezen; de omweg via het klembord vervalt.
- Tekstherkenning op het toestel zelf (Vision) in plaats van Tesseract van internet: sneller, offline, en geen script van buiten in een pagina die bij de kluis kan.
- Deelmenu en widget om vanuit een andere app iets vast te leggen.
- Icoon opnieuw exporteren op 1024 × 1024; nu is het vergroot vanaf 512.
