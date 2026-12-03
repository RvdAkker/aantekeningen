# Aantekeningen

De app heette eerst Klad; de lokale map heet daarom nog `~/Projects/klad`.

Web-app (PWA) als vervanger van Drafts: tijdelijke inbox die notities via Advanced URI doorzet naar de Obsidian-kluis "SecondBrain". Voertaal Nederlands.

## Opzet
- Statisch: `index.html`, `style.css`, `app.js`, `sw.js` (offline), `manifest.webmanifest`, iconen. Geen build-stap.
- Opslag lokaal per apparaat in `localStorage` (sleutels `klad.*`, de oude naam; niet hernoemen, anders zijn bestaande notities weg). Bewust geen synchronisatie.
- Alleen inbox en prullenmand; prullenmand wordt na 30 dagen geleegd. Doorgezette notities gaan naar de prullenmand (vangnet, met "Ongedaan maken").
- Na een pauze van `nieuwNaMinuten` (standaard 2) start de app met een lege notitie.
- Cursor staat bij openen (aan het eind) en bij terugkomen (`visibilitychange`, window `focus`) in de notitie: `cursorInNotitie()`. Niet als een ander veld actief is, Instellingen open is of op smal scherm een paneel open is. Op iPhone/iPad verschijnt het toetsenbord zonder tik niet (iOS staat dat niet toe).
- Markdown-opmaak in de notitie: de textarea heeft doorzichtige tekst; `#opmaak` eronder (`opmaakHtml()`, `toonOpmaak()`, scroll en breedte via `volgEditor()`) toont dezelfde tekst met kleuren voor `#`/`##`/`###`, `**vet**`, `==arceren==` en links (`[[…]]`, `[tekst](url)`, `https://…`); tekens als `**` blijven zichtbaar, gedimd. Kleuren (`--md-*` in style.css) komen uit Obsidian: ITS-thema via Style Settings (H1 #FF6400/#F26419, H2 #FFA100, H3 #547FBE, vet #000/#BCCAD8, links = accent2-lite #85DBDD/#55DDE0) en snippet `css_obsidian` (arceren: oranje vlak, witte tekst). Alleen kleur, achtergrond en `-webkit-text-stroke`: een andere lettergrootte of -dikte, of kerning/ligaturen, laat cursor en tekst uit elkaar lopen. Safari op iPhone/iPad zet textarea-tekst iets naar binnen; `meetBinnenruimte()` meet dat bij het starten (twee onzichtbare textarea's van 10 en 20 kolommen) en zet `--binnenruimte` als marge op de laag. Geen UA-detectie. Staat de cursor op een letter, kijk dan eerst naar die meting (`binnenruimte` in de console).
- Opsommingen: na Enter op een regel met `- `, `* `, `+ `, `• `, `1. ` of `1) ` (ook met `[ ] `) komt hetzelfde teken of het volgende nummer; Enter op een leeg item haalt het teken weg (`vervolgLijst()`). Gebeurt in de input-gebeurtenis ná de gewone Enter (niet in keydown), zodat iOS-autocorrectie blijft werken; via `execCommand` zodat ⌘Z werkt.
- Bovenste balk: ☰ (inbox), themaknop, teller `9c` met `1w` eronder (klein, lichtgrijs, rechts uitgelijnd, 10px van de plakknop; `telTekst()`: tekens = alles incl. spaties en regeleinden, woorden = stukken zonder spatie met minstens één letter of cijfer), plakknop (64px, oranje rand), prullenmand, +, Acties (oranje knop van 38px met een zwart rondje en oranje pijltje, svg). Geen boekenknop meer in de balk.
- Licht/donker: ronde knop naast ☰, zelfde als op het takendashboard (🌙 = nu licht, ☀️ = nu donker). Keuze in `klad.thema` ("licht"/"donker", gewone tekst, geen JSON); zonder keuze volgt de app het systeem. Een inline script in `<head>` zet `data-thema` op `<html>` vóór het tekenen (geen flits); `toonThema()` in app.js doet de rest, ook `meta theme-color`. Donkere kleuren staan in `:root[data-thema="donker"]`, niet in een media query.
- Sneltoetsen: ⌘[ wisselt het linkerpaneel (inbox en prullenmand), ⌘] het actiepaneel (vanuit 📚 eerst naar de acties). Ook met Ctrl; niet terwijl Instellingen open is. `preventDefault`, anders gaat de browser terug of vooruit.
- ⌘H of ⌘⇧H in de notitie = arceren, ⌘B = vet (`wisselOpmaak("==")` / `wisselOpmaak("**")`): het teken om de selectie (randspaties niet), of weghalen als het er al omheen of in staat; zonder selectie `==|==` of `**|**`; over meerdere regels per regel na het kopje-/lijst-/nummerteken. Alleen ⌘ (Ctrl+H is op de Mac backspace). Of de browser ⌘H aan de pagina geeft, is niet zeker (macOS: app verbergen, iPadOS: beginscherm); ⌘⇧H werkt in Safari en Chrome wel. Op de Mac van Remco werkt ⌘H nadat "Verberg Aantekeningen" in Systeeminstellingen › Toetsenbord › Appsneltoetsen een andere toets kreeg.

## Acties (`STANDAARD_ACTIES` in app.js, aan te passen via Instellingen)
- `template`: `obsidian://adv-uri?vault=…&commandid=templater-obsidian:create-<pad>&text=<2x gecodeerd>` plus `bron=aantekeningenapp` (vult `brontaak` in Taak en Ooit-misschien) en `extra`-parameters (bijv. `context`, `prio` voor taken; `snel: "ja"` slaat in het Taak-template de vragen over project, tijd en motivatie over, gebruikt door alle taakknoppen behalve ✅ Taak; zonder `prio` wordt het 4, zonder `context` geen context). Ook 📍 Locatie gebruikt `snel`: "Naam, Plaats" op regel 1 (of plaats op regel 2), geen vragen naar type en organisatie. 💭 Droom met `snel` vraagt niet naar een persoon. 🎭 Grap vraagt via de app niet naar vorm, premisse en onderwerp (`comedy-vorm` blijft leeg); het template reageert daarvoor op `bron=aantekeningenapp`, dus de actie zelf heeft geen `snel` nodig. Het template moet in Templater › Template hotkeys staan met "create" aan.
- `dagnotitie`: `daily=true&heading=<kop>&mode=append`, elke regel wordt `- HH:mm: regel`. Een opsommingsteken (`- `, `* `, `+ `, `• `) aan het begin valt weg, net als lege items (`zonderTeken()`, ook bij boeken); nummers blijven staan.
- `notitie`: `filepath=<map>/<titel>.md&data=…&mode=new`. Frontmatter `aangemaakt`/`aangepast`/`status: aangemaakt`, H1 = eerste regel, dan de rest, dan wikilink(s) uit `link`. Gebruikt voor + inbox, Goed idee (`1. Persoonlijk/6.💡ideeën`) en Uitspraak, Blogidee, 6 word story, Verlanglijst (`2. Kennis/1.🗄️referenties`).
- `alleenIcoon: true`: opeenvolgende acties komen samen in een emoji-raster (tot 6 per rij, daarboven gelijk verdeeld: 8 → 2 × 4). Inmiddels hebben alle acties alleen een emoji (vaste hoogte 46px). `nieuweRij: true` begint een eigen rij (👊💪👍 onder de taken).
- Instellingen bewaren de acties alleen als ze afwijken van `STANDAARD_ACTIES`; anders komen nieuwe standaardacties na een update vanzelf mee.
- Kleuren volgen het takendashboard (accent #F26419, zie `:root` in style.css).

## Snelmenu (balk onder de notitie)
- Emoji-balk onder het invoerveld met zelfgekozen acties; schuift horizontaal. Kiezen via Instellingen › "Snelmenu onder de notitie" (ook via "Snelmenu kiezen" onder het actiepaneel).
- Opslag `klad.snelmenu` = lijst met actienamen (`naam`); volgorde = die van de acties. Onbekende namen worden overgeslagen; lege lijst = geen balk (`body.met-snelmenu` uit).
- Verticaal vegen over de balk (touch, drempel 30px en duidelijk verticaal) of scrollen met trackpad/muiswiel (één wissel per beweging) wisselt naar de boekenrij (📚, `gesorteerdeBoeken()`, eigen volgorde) en terug (`snelModus`, niet bewaard). Zonder boeken: melding. `renderActies()` rendert het snelmenu mee.
- De balk staat in `main` onder de textarea. Body krimpt mee met `visualViewport` (`--hoogte`), dus de balk staat boven het toetsenbord; `html.toetsenbord` zet `--onder` (safe-area onderin) op 0. Knoppen doen `preventDefault` op mousedown, zodat de focus in de notitie blijft.

## Tabblad boeken (📚, via "📚 Lijst beheren" onder de boeken in het actiepaneel)
- De app kan niet in de kluis kijken. De lijst komt via het klembord: notitie `_DASHBOARD_/📚 Leeslijst voor Aantekeningen.md` (DataviewJS) kopieert JSON `{aantekeningen: "leeslijst", bijgewerkt, boeken:[{naam,pad}]}`; in de app "Plak lijst". Opslag `klad.leeslijst`.
- Boeken = soort boek/luisterboek met `geconsumeerd` leeg. Podcasts zijn eruit gehaald (december 2026); een oude lijst met `podcasts` wordt nog geaccepteerd, maar die worden genegeerd.
- Eigen volgorde: in 📚 via "Volgorde" (pijltjes ↑↓, "Klaar"). Opslag `klad.boekvolgorde` = lijst met paden, los van de lijst zelf, dus blijft na opnieuw plakken; nieuwe (of hernoemde) boeken komen achteraan. "Plak lijst" legt de volgorde daarna vast, zodat nieuwe boeken in volgorde van toevoegen onderaan blijven. Geldt ook voor het blok in het actiepaneel (`gesorteerdeBoeken()`).
- Dezelfde boeken staan ook compact onderaan het actiepaneel (kop "Boeken", `boekenBlok()` in app.js). De kop en de link naar het tabblad (onder de boeken) staan er altijd, ook zonder lijst (anders kom je niet bij "Plak lijst"). Verversen, plakken en volgorde gaan via het tabblad 📚.
- Kiezen = `filepath=<pad>&mode=append&data=- regel…` (elke regel een opsommingsteken). Let op: bestaat het pad niet meer, dan maakt Advanced URI een nieuw bestand; lijst dus verversen na hernoemen.

## Online
- GitHub: RvdAkker/aantekeningen (openbaar), GitHub Pages vanaf `main`: https://rvdakker.github.io/aantekeningen/
- `gh` en `git push` werken alleen buiten de sandbox (sleutelhanger).
- Wachten op een nieuwe Pages-build (curl-lus op `sw.js`) ook buiten de sandbox draaien; binnen de sandbox faalt die stil.
- Het oude adres `/klad/` werkt niet meer. Notities blijven bewaard, omdat localStorage per domein (rvdakker.github.io) geldt.

## Templates in de kluis
Templates in `x/0.templates/` (Persoon, Organisatie, Locatie, Boek, Film, Podcast, Droom, Grap en comedy, Telefoongesprek, Overleg, Bijeenkomst, taken/Taak, taken/Ooit-misschien) beginnen met het blok "Externe invoer via Advanced URI". Dat leest `text` (Klad/Drafts: eerste regel = titel, de rest = aantekeningen) of `naam` (Opdrachten-app). Zonder invoer stellen ze de gewone vragen. Bij Grap komt de rest onder "Setup".

Doet een template-actie niets, kijk dan of het commando bestaat: `obsidian commands filter=templater-obsidian:create` (Obsidian-CLI, met tijdslimiet draaien, want hij blijft soms hangen). Een hotkey die net is toegevoegd, werkt pas na `obsidian plugin:reload id=templater-obsidian`, of op de telefoon na het herstarten van Obsidian.

## Let op
- Verhoog `VERSIE` in `sw.js` bij elke wijziging. De nieuwe service worker haalt verse bestanden op (`cache: "reload"`) en de pagina herlaadt zich één keer bij `controllerchange`.
- Lokaal testen: `python3 -m http.server 8765` in deze map, dan http://localhost:8765.
