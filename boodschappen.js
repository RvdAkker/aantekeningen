// Boodschappenlijst: één lijst met twee weergaven. Simpel = plat, in volgorde van toevoegen.
// Uitgebreid = per groep in winkelvolgorde, met "Sjabloon tonen" om artikelen te kiezen en "Bewerken".
// Alles staat lokaal (localStorage), zoals de notities. Het sjabloon staat NIET in de code (de repo
// is openbaar): standaard alleen de groepsnamen; de artikelen plak je via Bewerken › Als tekst.
// Artikelen uit WhatsApp: plakken, of een screenshot laten lezen (Tesseract, alleen bij gebruik geladen).

const SLEUTEL = {
  lijst: "klad.boodschappen", // { weergave, kiezen, open, gezien, items: [{ id, naam, af, t }] }
  sjabloon: "klad.boodschappensjabloon", // { groepen: [{ naam, artikelen: [naam] }] }
  ruis: "klad.boodschappenruis", // sleutels van wat je bij toevoegen uitvinkte (namen uit de app-groep e.d.)
  negeer: "klad.boodschappennegeer", // namen en woorden die nooit in de voorstellen komen (Bewerken › Nooit voorstellen)
};
const STANDAARD_GROEPEN = [
  "Groente en fruit", "Vlees en vleeswaren", "Brood", "Zuivel", "Pasta en sauzen", "Glutenvrij", "Verzorging",
  "Kruiden en repen", "Snoep", "Koek en thee", "Drinken", "Chips en nootjes", "Overig", "Diepvries",
];
// Trefwoorden per standaardgroep (gewone woorden, niets persoonlijks); alleen als voorstel, als het sjabloon geen raad weet.
const TREFWOORDEN = {
  "Groente en fruit": "appel peer banaan bananen sinaasappel mandarijn citroen limoen druif druiven aardbei aardbeien framboos frambozen bessen kiwi mango ananas meloen perzik nectarine pruim avocado tomaat tomaten komkommer paprika sla ijsbergsla rucola spinazie andijvie boerenkool prei uien sjalot knoflook wortel wortels winterpeen aardappel aardappelen kriel broccoli bloemkool courgette aubergine champignon champignons paddenstoelen sperziebonen boontjes erwten mais spruiten witlof radijs bleekselderij venkel bieten gember peterselie bieslook basilicum koriander groente groenten fruit",
  "Vlees en vleeswaren": "vlees gehakt kip kipfilet kipdijen biefstuk steak worst worstjes rookworst braadworst spek spekjes bacon ham salami cervelaat rosbief filet fricandeau rollade hamburger hamburgers schnitzel karbonade shoarma kalkoen vleeswaren vis zalm tonijn kabeljauw garnalen",
  "Brood": "brood broodje broodjes bolletjes bollen stokbrood croissant croissants beschuit crackers toast pistolets wraps tortilla krentenbollen",
  "Zuivel": "melk karnemelk yoghurt kwark vla pudding kaas boter margarine roomboter room slagroom kookroom cremefraiche eieren skyr toetje toetjes zuivel",
  "Pasta en sauzen": "pasta spaghetti macaroni penne fusilli tagliatelle lasagne noedels mie rijst couscous saus pastasaus pesto ketchup mayonaise mosterd tomatenpuree passata tomatenblokjes olie olijfolie azijn bouillon",
  "Glutenvrij": "glutenvrij glutenvrije",
  "Verzorging": "shampoo conditioner douchegel zeep handzeep tandpasta tandenborstel deodorant scheermesjes scheerschuim maandverband tampons inlegkruisjes dagcreme nachtcreme bodylotion zonnebrand zonnebrandcreme watten wattenstaafjes pleisters luiers billendoekjes haarlak mondwater flosdraad",
  "Kruiden en repen": "kruiden kruidenmix peper zout poeder kaneel nootmuskaat oregano kerrie curry komijn reep repen mueslireep mueslirepen",
  "Snoep": "snoep snoepjes drop dropjes chocolade chocola winegums zuurtjes lollys kauwgom spekkies marshmallows pepermunt toffees",
  "Koek en thee": "koek koeken koekjes biscuit biscuits stroopwafels ontbijtkoek speculaas thee theezakjes koffie koffiebonen koffiepads cacao",
  "Drinken": "water spa bronwater cola fanta sprite sap jus limonade siroop ranja bier wijn frisdrank icetea tonic",
  "Chips en nootjes": "chips nootjes noten pinda pindas cashewnoten amandelen walnoten borrelnoten zoutjes popcorn",
  "Overig": "wcpapier toiletpapier keukenrol keukenpapier vuilniszakken afvalzakken afwasmiddel vaatwastabletten wasmiddel wasverzachter allesreiniger schoonmaakmiddel sponsjes batterijen aluminiumfolie huishoudfolie diepvrieszakjes boterhamzakjes lucifers kaarsen pindakaas hagelslag jam chocopasta appelstroop honing",
  "Diepvries": "diepvries ijs ijsjes friet patat frites pizza pizzas vissticks bitterballen kroketten frikandellen loempia ijsblokjes",
};
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
// Controlegetal van precies dit bestand: is het bij de CDN gewijzigd, dan laadt het niet. Bij een andere versie opnieuw berekenen.
const TESSERACT_CONTROLE = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";
const UUR = 60 * 60 * 1000;

let toast = () => {};
let bijOpenen = () => {};
let bijSluiten = () => {};

// ── Opslag ─────────────────────────────────────────────────────
function lees(sleutel) {
  try {
    return JSON.parse(localStorage.getItem(sleutel) || "null");
  } catch {
    return null;
  }
}
function schrijf(sleutel, waarde) {
  try {
    localStorage.setItem(sleutel, JSON.stringify(waarde));
  } catch (e) {
    toast("Opslaan lukt niet: " + e.message);
  }
}
function leesLijst() {
  const l = lees(SLEUTEL.lijst) || {};
  return {
    weergave: l.weergave === "simpel" ? "simpel" : "uitgebreid",
    kiezen: !!l.kiezen,
    open: !!l.open,
    gezien: Number(l.gezien) || 0,
    items: (Array.isArray(l.items) ? l.items : [])
      .filter((i) => i && typeof i.naam === "string" && i.naam.trim())
      .map((i) => ({ id: String(i.id || nieuwId()), naam: i.naam, af: !!i.af, t: Number(i.t) || 0, ...(i.alles ? { alles: i.alles === "af" ? "af" : true } : {}) })),
  };
}
function leesSjabloon() {
  const s = lees(SLEUTEL.sjabloon);
  const groepen = Array.isArray(s?.groepen)
    ? s.groepen.filter((g) => g && typeof g.naam === "string")
      .map((g) => ({ naam: g.naam, artikelen: (Array.isArray(g.artikelen) ? g.artikelen : []).filter((a) => typeof a === "string" && a.trim()) }))
    : null;
  return { groepen: groepen || STANDAARD_GROEPEN.map((naam) => ({ naam, artikelen: [] })) };
}

let lijst = leesLijst();
let sjabloon = leesSjabloon();
let bewerken = false; // sjabloon bewerken (niet bewaard)

const bewaarLijst = () => schrijf(SLEUTEL.lijst, lijst);
// Nooit voorstellen (bij plakken of een foto): namen uit de app-groep e.d. Lokaal, niet in de code (openbare repo).
const leesNegeer = () => { const n = lees(SLEUTEL.negeer); return Array.isArray(n) ? n.filter((x) => typeof x === "string" && x.trim()) : []; };
function zetNegeer(woorden) {
  const gezien = new Set();
  schrijf(SLEUTEL.negeer, woorden.map(schoon).filter((w) => w && !gezien.has(sleutel(w)) && gezien.add(sleutel(w))));
}
function bewaarSjabloon() {
  schrijf(SLEUTEL.sjabloon, sjabloon);
  indexeer();
}

// ── Hulpjes ────────────────────────────────────────────────────
const $ = (s) => document.querySelector(s);
const nieuwId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function el(tag, eigenschappen = {}, ...kinderen) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschappen)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kinderen);
  return e;
}
const kloon = (x) => JSON.parse(JSON.stringify(x));
const nl = (a, b) => a.localeCompare(b, "nl", { sensitivity: "base" });
const zonderAccenten = (s) => s.toLocaleLowerCase("nl").normalize("NFD").replace(/[̀-ͯ]/g, "");
// "Wc-papier", "wc papier" en "WC papier" zijn hetzelfde artikel; "chips paprika" = "Paprika chips".
const sleutel = (s) => zonderAccenten(s).replace(/[^\p{L}\p{N}]+/gu, "");
const woordsleutel = (s) => zonderAccenten(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
const hoofdletter = (s) => s.charAt(0).toLocaleUpperCase("nl") + s.slice(1);
const schoon = (s) => String(s || "").replace(/\s+/g, " ").trim();

// Waar staat een artikel in het sjabloon? { groep, plek, naam } of null.
let index = new Map();
let woordindex = new Map();
function indexeer() {
  index = new Map();
  woordindex = new Map();
  sjabloon.groepen.forEach((g, groep) => g.artikelen.forEach((naam, plek) => {
    const info = { groep, plek, naam };
    if (!index.has(sleutel(naam))) index.set(sleutel(naam), info);
    if (!woordindex.has(woordsleutel(naam))) woordindex.set(woordsleutel(naam), info);
  }));
}
const zoekArtikel = (naam) => index.get(sleutel(naam)) || woordindex.get(woordsleutel(naam)) || null;
// In een zin ("kunnen jullie aan de bananen denken"): het langste artikel waarvan alle woorden erin staan.
function artikelInZin(zin) {
  const woorden = new Set(woordsleutel(zin).split(" "));
  let beste = null, lengte = 0;
  for (const [ws, info] of woordindex) {
    const deel = ws.split(" ");
    if (deel.length > lengte && deel.every((w) => woorden.has(w))) { beste = info; lengte = deel.length; }
  }
  return beste;
}
const opLijst = (naam) => lijst.items.find((i) => sleutel(i.naam) === sleutel(naam));
const aantalArtikelen = () => sjabloon.groepen.reduce((n, g) => n + g.artikelen.length, 0);

// ── Lijst wijzigen ─────────────────────────────────────────────
// Afgevinkt artikel weer nodig: achteraan, net als een nieuw artikel (Simpel toont de volgorde van toevoegen).
function weerNodig(item) {
  const { alles, ...rest } = item; // zelf weer nodig: niet meer van "Alles aan"
  lijst.items = lijst.items.filter((i) => i !== item);
  lijst.items.push({ ...rest, af: false, t: Date.now() });
  return lijst.items.at(-1);
}
// Toevoegen met de schrijfwijze uit het sjabloon. Staat het er al op en is het afgevinkt, dan weer nodig.
function voegToe(namen) {
  let erbij = 0, alGehad = 0;
  for (const ruw of namen) {
    let naam = schoon(ruw);
    if (!naam) continue;
    naam = zoekArtikel(naam)?.naam || hoofdletter(naam);
    const bestaand = opLijst(naam);
    if (bestaand && !bestaand.af) { delete bestaand.alles; alGehad++; continue; }
    if (bestaand) weerNodig(bestaand);
    else lijst.items.push({ id: nieuwId(), naam, af: false, t: Date.now() });
    erbij++;
  }
  bewaarLijst();
  render();
  return { erbij, alGehad };
}
function vink(id) {
  const item = lijst.items.find((i) => i.id === id);
  if (!item) return;
  item.af = !item.af;
  bewaarLijst();
  render();
}
// Weghalen met "Ongedaan maken": de oude items terugzetten.
function haalWeg(filter, melding) {
  const voor = kloon(lijst.items);
  const blijft = lijst.items.filter((i) => !filter(i));
  if (blijft.length === lijst.items.length) return;
  lijst.items = blijft;
  bewaarLijst();
  render();
  toast(melding, "Ongedaan maken", () => { lijst.items = voor; bewaarLijst(); render(); });
}
// In "Sjabloon tonen": tik = op de lijst; nog een keer = eraf; afgevinkt = weer nodig.
function kies(naam) {
  const item = opLijst(naam);
  if (!item) lijst.items.push({ id: nieuwId(), naam, af: false, t: Date.now() });
  else if (item.af) weerNodig(item);
  else lijst.items = lijst.items.filter((i) => i !== item);
  bewaarLijst();
  render();
}

// Alles aan: elk artikel uit het sjabloon op de lijst (afgevinkte weer nodig), gemerkt met `alles`.
// Alles uit haalt alleen die weer weg: wat je zelf had toegevoegd, blijft staan (een afgevinkt artikel gaat terug in de kar).
const allesGekozen = () => aantalArtikelen() > 0
  && sjabloon.groepen.every((g) => g.artikelen.every((a) => { const i = opLijst(a); return i && !i.af; }));
function kiesAlles() {
  const voor = kloon(lijst.items);
  let n = 0;
  for (const g of sjabloon.groepen) for (const naam of g.artikelen) {
    const item = opLijst(naam);
    if (!item) lijst.items.push({ id: nieuwId(), naam, af: false, t: Date.now(), alles: true });
    else if (item.af) weerNodig(item).alles = "af";
    else continue;
    n++;
  }
  bewaarLijst();
  render();
  toast(`${n} artikelen op de lijst`, "Ongedaan maken", () => { lijst.items = voor; bewaarLijst(); render(); });
}
function allesUit() {
  const voor = kloon(lijst.items);
  const n = lijst.items.filter((i) => i.alles).length;
  lijst.items = lijst.items.filter((i) => i.alles !== true);
  for (const i of lijst.items) if (i.alles) { i.af = true; delete i.alles; }
  bewaarLijst();
  render();
  toast(`${n} ${n === 1 ? "artikel" : "artikelen"} van ‘Alles aan’ weggehaald`, "Ongedaan maken", () => { lijst.items = voor; bewaarLijst(); render(); });
}

// ── Invoerveld ─────────────────────────────────────────────────
function voegToeVanInvoer(ruw) {
  const naam = schoon(ruw);
  if (!naam) return;
  const { erbij } = voegToe([naam]);
  if (!erbij) toast(`${zoekArtikel(naam)?.naam || hoofdletter(naam)} staat al op de lijst`);
  $("#bsNieuw").value = "";
  toonVoorstel();
  const lijstvak = $("#bsLijst");
  if (lijst.weergave === "simpel") lijstvak.scrollTop = lijstvak.scrollHeight;
}
// Voorstellen onder het veld terwijl je typt: artikelen uit het sjabloon (eerst wat ermee begint, dan een woord
// dat ermee begint), niet wat al op de lijst staat. Tik = meteen op de lijst. Bewust geen <datalist>: daarmee
// deed Enter op de iPhone niets en vulde een voorstel alleen het veld.
function toonVoorstel() {
  const vak = $("#bsVoorstel");
  const s = sleutel($("#bsNieuw").value);
  const begin = [], woord = [];
  if (s) for (const a of index.values()) {
    const item = opLijst(a.naam);
    if (item && !item.af) continue;
    if (sleutel(a.naam).startsWith(s)) begin.push(a.naam);
    else if (a.naam.split(/[\s-]+/).some((w) => sleutel(w).startsWith(s))) woord.push(a.naam);
  }
  const namen = [...begin.sort(nl), ...woord.sort(nl)].slice(0, 8);
  vak.hidden = !namen.length;
  vak.replaceChildren(...namen.map((naam) => el("button", {
    type: "button", class: "bs-chip",
    onmousedown: (e) => e.preventDefault(), // de focus (en het toetsenbord) blijft in het veld
    onclick: () => voegToeVanInvoer(naam),
  }, naam)));
  vak.scrollLeft = 0;
}

// ── Winkelvolgorde (Simpel) ────────────────────────────────────
// Zet wat nog gehaald moet worden in de volgorde van het sjabloon. Staat een artikel er nog niet in, dan stelt de app
// een groep voor: eerst op de artikelen in het sjabloon, dan op trefwoorden. Het eind van een samenstelling telt
// het zwaarst ("Paprika chips" = chips, "Appelsap" = sap).
function stelGroepVoor(naam) {
  const s = sleutel(naam);
  const vormen = [...new Set([s, s.replace(/(tjes|jes|en|s)$/, "")])].filter((v) => v.length >= 3);
  const tref = new Map(Object.entries(TREFWOORDEN).map(([g, w]) => [sleutel(g), w.split(" ")]));
  let beste = -1, score = 0;
  const weeg = (gi, woord, extra) => {
    if (woord.length < 3) return;
    for (const v of vormen) {
      const punten = v.endsWith(woord) || woord.endsWith(v) ? 300 + extra + woord.length
        : v.includes(woord) ? 100 + extra + woord.length : 0;
      if (punten > score) { score = punten; beste = gi; }
    }
  };
  const glutenvrij = sjabloon.groepen.findIndex((g) => sleutel(g.naam) === "glutenvrij");
  if (glutenvrij >= 0 && s.includes("glutenvrij")) return glutenvrij; // "Glutenvrije pasta" hoort bij Glutenvrij
  sjabloon.groepen.forEach((g, gi) => {
    for (const a of g.artikelen) weeg(gi, sleutel(a), 100);
    for (const w of tref.get(sleutel(g.naam)) || []) weeg(gi, sleutel(w), 0);
  });
  return beste;
}
function winkelvolgorde() {
  const los = lijst.items.filter((i) => !i.af && !zoekArtikel(i.naam));
  if (!los.length || !sjabloon.groepen.length) return sorteer();
  $("#bsGroepLijst").replaceChildren(...los.map((item) => {
    const voorstel = stelGroepVoor(item.naam);
    return el("label", { class: "bs-kandidaat", "data-naam": item.naam },
      el("span", { class: "bs-kandidaat-tekst" }, el("strong", {}, item.naam), el("small", {}, voorstel < 0 ? "geen voorstel" : "voorstel")),
      el("select", { class: "bs-groepselect", "aria-label": `Groep voor ${item.naam}` },
        el("option", { value: "" }, "Geen groep"),
        ...sjabloon.groepen.map((g, gi) => el("option", { value: String(gi), selected: gi === voorstel }, g.naam))));
  }));
  $("#dlgBsGroep").showModal();
}
function sorteer(sjabloonVoor = null) {
  const voor = kloon(lijst.items);
  const open = lijst.items.filter((i) => !i.af);
  const af = lijst.items.filter((i) => i.af);
  const plek = (i) => { const a = zoekArtikel(i.naam); return a ? [a.groep, a.plek] : [-1, 0]; };
  lijst.items = [...open.map((i, n) => ({ i, n, p: plek(i) }))
    .sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.n - b.n).map((x) => x.i), ...af];
  bewaarLijst();
  render();
  toast("Op winkelvolgorde gezet", "Ongedaan maken", () => {
    lijst.items = voor;
    bewaarLijst();
    if (sjabloonVoor) { sjabloon = sjabloonVoor; bewaarSjabloon(); }
    render();
  });
}

// ── Slepen (Simpel) ────────────────────────────────────────────
// ≡ vasthouden en slepen; de andere rijen schuiven mee. Bij de boven- of onderrand scrolt de lijst.
function sleep(e) {
  if (e.button > 0) return;
  e.preventDefault();
  const greep = e.currentTarget;
  const li = greep.closest(".bs-rij");
  const ul = li.parentElement;
  const scroller = $("#bsLijst");
  const rijen = [...ul.children];
  const van = rijen.indexOf(li);
  const vakken = rijen.map((r) => r.getBoundingClientRect());
  const h = vakken[van].height;
  const startY = e.clientY, startScroll = scroller.scrollTop;
  let y = e.clientY, naar = van, frame = 0;
  greep.setPointerCapture?.(e.pointerId);
  li.classList.add("sleept");
  ul.classList.add("sleepbezig");
  const bijwerken = () => {
    const dy = y - startY + scroller.scrollTop - startScroll;
    li.style.transform = `translateY(${dy}px)`;
    const midden = vakken[van].top + h / 2 + dy;
    naar = rijen.filter((r, i) => i !== van && vakken[i].top + vakken[i].height / 2 < midden).length;
    rijen.forEach((r, i) => {
      if (i === van) return;
      const schuif = van < naar && i > van && i <= naar ? -h : naar < van && i >= naar && i < van ? h : 0;
      r.style.transform = schuif ? `translateY(${schuif}px)` : "";
    });
  };
  const lus = () => {
    const vak = scroller.getBoundingClientRect();
    const v = y < vak.top + 50 ? -Math.ceil((vak.top + 50 - y) / 5) : y > vak.bottom - 50 ? Math.ceil((y - vak.bottom + 50) / 5) : 0;
    if (v) { const oud = scroller.scrollTop; scroller.scrollTop += v; if (scroller.scrollTop !== oud) bijwerken(); }
    frame = requestAnimationFrame(lus);
  };
  frame = requestAnimationFrame(lus);
  const beweeg = (ev) => { y = ev.clientY; bijwerken(); };
  const klaar = () => {
    cancelAnimationFrame(frame);
    greep.removeEventListener("pointermove", beweeg);
    greep.removeEventListener("pointerup", klaar);
    greep.removeEventListener("pointercancel", klaar);
    if (naar !== van) {
      const open = lijst.items.filter((i) => !i.af);
      const af = lijst.items.filter((i) => i.af);
      open.splice(naar, 0, ...open.splice(van, 1));
      lijst.items = [...open, ...af];
      bewaarLijst();
    }
    render();
  };
  greep.addEventListener("pointermove", beweeg);
  greep.addEventListener("pointerup", klaar);
  greep.addEventListener("pointercancel", klaar);
}

// ── Sjabloon wijzigen ──────────────────────────────────────────
// Elke wijziging die iets weghaalt, kan terug ("Ongedaan maken").
function wijzigSjabloon(wijziging, melding = "") {
  const voor = kloon(sjabloon);
  wijziging();
  bewaarSjabloon();
  render();
  if (melding) toast(melding, "Ongedaan maken", () => { sjabloon = voor; bewaarSjabloon(); render(); });
}
// Nieuw artikel in een groep: op alfabetische plek als de groep alfabetisch is, anders achteraan.
function zetInGroep(gi, naam) {
  const artikelen = sjabloon.groepen[gi].artikelen;
  const alfabetisch = artikelen.every((a, i) => i === 0 || nl(artikelen[i - 1], a) <= 0);
  const plek = alfabetisch ? artikelen.findIndex((a) => nl(a, naam) > 0) : -1;
  artikelen.splice(plek < 0 ? artikelen.length : plek, 0, naam);
}
function nieuwArtikel(gi, ruw) {
  const naam = hoofdletter(schoon(ruw));
  if (!naam) return false;
  const bestaand = zoekArtikel(naam);
  if (bestaand) {
    toast(`${bestaand.naam} staat al in ${sjabloon.groepen[bestaand.groep].naam}`);
    return false;
  }
  wijzigSjabloon(() => zetInGroep(gi, naam));
  return true;
}
// Een los artikel (niet in het sjabloon) in een groep zetten.
function inSjabloon(item, gi) {
  wijzigSjabloon(() => zetInGroep(gi, item.naam));
  toast(`${item.naam} staat nu in ${sjabloon.groepen[gi].naam}`);
}
// Naam wijzigen: ook op de lijst, zodat het artikel in zijn groep blijft. Leeg = weghalen.
function hernoemArtikel(gi, ai, ruw) {
  const oud = sjabloon.groepen[gi].artikelen[ai];
  const naam = schoon(ruw);
  if (!naam) return wijzigSjabloon(() => sjabloon.groepen[gi].artikelen.splice(ai, 1), `${oud} weggehaald`);
  if (naam === oud) return;
  sjabloon.groepen[gi].artikelen[ai] = naam;
  bewaarSjabloon();
  let veranderd = false;
  for (const i of lijst.items) if (sleutel(i.naam) === sleutel(oud)) { i.naam = naam; veranderd = true; }
  if (veranderd) bewaarLijst();
}
function hernoemGroep(gi, ruw) {
  const naam = schoon(ruw);
  if (!naam) return render(); // lege naam: de oude terug
  sjabloon.groepen[gi].naam = naam;
  bewaarSjabloon();
}
// ↑ op het eerste artikel van een groep schuift het naar de groep erboven (↓ op het laatste: naar beneden).
function verplaatsArtikel(gi, ai, stap) {
  const groepen = sjabloon.groepen;
  const artikelen = groepen[gi].artikelen;
  const naam = artikelen[ai];
  let doel;
  if (ai + stap >= 0 && ai + stap < artikelen.length) {
    [artikelen[ai], artikelen[ai + stap]] = [artikelen[ai + stap], artikelen[ai]];
    doel = [gi, ai + stap];
  } else {
    const gj = gi + stap;
    if (gj < 0 || gj >= groepen.length) return;
    artikelen.splice(ai, 1);
    if (stap < 0) groepen[gj].artikelen.push(naam);
    else groepen[gj].artikelen.unshift(naam);
    doel = [gj, stap < 0 ? groepen[gj].artikelen.length - 1 : 0];
  }
  bewaarSjabloon();
  render();
  focusOp(`a${doel[0]}.${doel[1]}${stap < 0 ? "↑" : "↓"}`);
}
function verplaatsGroep(gi, stap) {
  const groepen = sjabloon.groepen;
  const gj = gi + stap;
  if (gj < 0 || gj >= groepen.length) return;
  [groepen[gi], groepen[gj]] = [groepen[gj], groepen[gi]];
  bewaarSjabloon();
  render();
  focusOp(`g${gj}${stap < 0 ? "↑" : "↓"}`);
}
// Focus terug op dezelfde pijl (of de volgende ernaast als die nu uit staat), zodat je kunt doortikken.
function focusOp(sleutelwaarde) {
  const knop = document.querySelector(`#bsLijst [data-focus="${sleutelwaarde}"]`);
  if (knop && !knop.disabled) knop.focus();
}

// ── Sjabloon als tekst (## Groep / - Artikel) ──────────────────
const NOOIT = "Nooit voorstellen";
function alsTekst() {
  const blokken = sjabloon.groepen.map((g) => [`## ${g.naam}`, ...g.artikelen.map((a) => `- ${a}`)].join("\n"));
  const negeer = leesNegeer();
  if (negeer.length) blokken.push([`## ${NOOIT}`, ...negeer.map((w) => `- ${w}`)].join("\n"));
  return blokken.join("\n\n") + "\n";
}
// Kopjes (#, ## …) zijn groepen; regels met -, *, • of [ ] zijn artikelen. Staan er nergens zulke tekens,
// dan is elke gewone regel een artikel. "(17)" achter een kopje (aantal) valt weg. Groepen zonder artikelen
// vallen weg als er ook groepen met artikelen zijn (zo telt een titel bovenaan niet mee).
// Het kopje "Nooit voorstellen" is geen groep maar de lijst met namen en woorden die nooit voorgesteld worden.
// Geeft { groepen, negeer } (negeer = null als dat kopje er niet in staat).
function leesTekst(tekst) {
  const regels = tekst.replace(/\r\n?/g, "\n").split("\n");
  const metTeken = regels.some((r) => /^\s*(?:[-*+•]|\[[ xX]?\])\s+\S/.test(r));
  const groepen = [];
  let groep = null;
  let negeer = null;
  for (const r of regels) {
    const kop = r.match(/^\s*#{1,6}\s+(.*)$/);
    if (kop) {
      const naam = schoon(kop[1].replace(/\s*\(\d+\)\s*$/, ""));
      groep = naam ? { naam, artikelen: [] } : null;
      if (groep && sleutel(naam) === sleutel(NOOIT)) negeer = groep;
      else if (groep) groepen.push(groep);
      continue;
    }
    const item = r.match(/^\s*(?:[-*+•]\s+)?(?:\[[ xX]?\]\s+)?(.*)$/);
    const isItem = metTeken ? /^\s*(?:[-*+•]|\[[ xX]?\])\s+\S/.test(r) : !!schoon(r);
    if (!isItem) continue;
    const naam = schoon(item[1]);
    if (!naam) continue;
    if (!groep) { groep = { naam: "Overig", artikelen: [] }; groepen.push(groep); }
    if (!groep.artikelen.some((a) => sleutel(a) === sleutel(naam))) groep.artikelen.push(naam);
  }
  return {
    groepen: groepen.some((g) => g.artikelen.length) ? groepen.filter((g) => g.artikelen.length) : groepen,
    negeer: negeer ? negeer.artikelen : null,
  };
}

// ── Weergave ───────────────────────────────────────────────────
export const boodschappenOpen = () => document.body.classList.contains("boodschappen-open");

function render() {
  if (!boodschappenOpen()) return teller();
  document.querySelectorAll("#bsWeergave button").forEach((b) => {
    const actief = b.dataset.weergave === lijst.weergave;
    b.classList.toggle("actief", actief);
    b.setAttribute("aria-selected", String(actief));
  });
  $("#bsInvoer").hidden = bewerken;
  if (bewerken) $("#bsVoorstel").hidden = true;
  renderOpties();
  const inhoud = bewerken ? bewerkLijst()
    : lijst.weergave === "simpel" ? simpeleLijst()
    : lijst.kiezen ? kiesLijst()
    : winkelLijst();
  $("#bsLijst").replaceChildren(...inhoud);
  renderVoet();
  teller();
}

// Getal op de 🛒-knop: wat nog gehaald moet worden.
function teller() {
  const aantal = lijst.items.filter((i) => !i.af).length;
  const t = $("#bsTeller");
  t.textContent = aantal;
  t.hidden = !aantal;
  $("#btnBoodschappen").setAttribute("aria-label", aantal ? `Boodschappenlijst, ${aantal} te halen` : "Boodschappenlijst");
}

function renderOpties() {
  const balk = $("#bsOpties");
  if (bewerken) {
    balk.hidden = false;
    balk.replaceChildren(
      el("strong", {}, "Sjabloon bewerken"), el("span", { class: "ruimte" }),
      el("button", { type: "button", class: "link", onclick: openTekst }, "Als tekst"),
      el("button", { type: "button", class: "knop accent", onclick: () => { bewerken = false; render(); } }, "Klaar"));
    return;
  }
  if (lijst.weergave === "simpel") {
    balk.hidden = lijst.items.filter((i) => !i.af).length < 2;
    balk.replaceChildren(el("span", { class: "uitleg" }, "Sleep ≡ om te schuiven"), el("span", { class: "ruimte" }),
      el("button", { type: "button", class: "link", onclick: winkelvolgorde }, "Op winkelvolgorde"));
    return;
  }
  balk.hidden = false;
  const schakel = el("input", {
    type: "checkbox", role: "switch", checked: lijst.kiezen,
    onchange: (e) => { lijst.kiezen = e.target.checked; bewaarLijst(); render(); $("#bsLijst").scrollTop = 0; },
  });
  balk.replaceChildren(
    el("label", { class: "schakel" }, schakel, "Sjabloon tonen"), el("span", { class: "ruimte" }),
    ...(lijst.kiezen ? [
      lijst.items.some((i) => i.alles)
        ? el("button", { type: "button", class: "link", onclick: allesUit }, "Alles uit")
        : el("button", { type: "button", class: "link", onclick: kiesAlles, disabled: !aantalArtikelen() || allesGekozen() }, "Alles aan"),
      el("button", { type: "button", class: "link", onclick: () => { bewerken = true; render(); $("#bsLijst").scrollTop = 0; } }, "Bewerken"),
    ] : []));
}

function renderVoet() {
  const voet = $("#bsVoet");
  if (bewerken) {
    voet.replaceChildren(el("span", {}, `${aantalArtikelen()} artikelen in ${sjabloon.groepen.length} groepen`));
    return;
  }
  const te = lijst.items.filter((i) => !i.af).length;
  const af = lijst.items.length - te;
  const tekst = !lijst.items.length ? "De lijst is leeg"
    : (te ? `${te} te halen` : "Alles gehaald 🎉") + (af ? ` · ${af} in de kar` : "");
  // Eén knop (past op een smal scherm): eerst de afgevinkte weghalen, daarna kan de hele lijst leeg.
  const knop = af ? el("button", { type: "button", class: "link", onclick: () => haalWeg((i) => i.af, `${af} afgevinkt weggehaald`) }, "Afgevinkte weghalen")
    : lijst.items.length ? el("button", { type: "button", class: "link gevaar", onclick: () => haalWeg(() => true, "Lijst leeggemaakt") }, "Leegmaken")
    : "";
  voet.replaceChildren(el("span", {}, tekst), el("span", { class: "ruimte" }), knop);
}

const leeg = (...inhoud) => el("div", { class: "leeg" }, ...inhoud);

function rij(item, { groepKiezer = false, greep = false } = {}) {
  return el("li", { class: "bs-rij" + (item.af ? " af" : "") },
    el("button", { type: "button", class: "bs-vink", "aria-pressed": String(item.af), onclick: () => vink(item.id) },
      el("span", { class: "bs-bol", "aria-hidden": "true" }), el("span", { class: "bs-naam" }, item.naam)),
    ...(groepKiezer ? [groepKeuze(item)] : []),
    el("button", {
      type: "button", class: "knop bs-weg", title: "Van de lijst halen", "aria-label": `${item.naam} van de lijst halen`,
      onclick: () => haalWeg((i) => i.id === item.id, `${item.naam} weggehaald`),
    }, "✕"),
    ...(greep ? [el("button", {
      type: "button", class: "knop bs-greep", title: "Sleep om te verplaatsen", "aria-label": `${item.naam} verslepen`, onpointerdown: sleep,
    }, "≡")] : []));
}
// Los artikel: kies een groep (gewone keuzelijst, op iOS het draaiwiel) en het staat voortaan in het sjabloon.
function groepKeuze(item) {
  const select = el("select", {
    "aria-label": `Groep voor ${item.naam}`,
    onchange: (e) => { if (e.target.value !== "") inSjabloon(item, Number(e.target.value)); },
  }, el("option", { value: "" }, "Groep kiezen…"), ...sjabloon.groepen.map((g, gi) => el("option", { value: String(gi) }, g.naam)));
  return el("label", { class: "bs-groepkies", title: "In het sjabloon zetten" }, "Groep ▾", select);
}

function simpeleLijst() {
  if (!lijst.items.length) return [leeg("Nog niets op de lijst.", el("br"), "Typ hierboven een artikel, of plak het uit WhatsApp.")];
  const open = lijst.items.filter((i) => !i.af);
  const af = lijst.items.filter((i) => i.af);
  return [
    ...(open.length ? [el("ul", { class: "bs-rijen" }, ...open.map((i) => rij(i, { greep: open.length > 1 })))] : []),
    ...(af.length ? [karKop(af.length), el("ul", { class: "bs-rijen" }, ...af.map((i) => rij(i)))] : []),
  ];
}

// Winkelen: per groep in winkelvolgorde, alleen wat nog gehaald moet worden. Losse artikelen (niet in het sjabloon)
// staan bovenaan, zodat je ze niet vergeet. Afgevinkt gaat naar "In de kar" onderaan, ook per groep.
function winkelLijst() {
  if (!lijst.items.length) return [leeg("Nog niets op de lijst.", el("br"), "Zet ‘Sjabloon tonen’ aan om artikelen te kiezen, of typ hierboven.")];
  const open = lijst.items.filter((i) => !i.af);
  const af = lijst.items.filter((i) => i.af);
  return [
    ...perGroep(open, { groepKiezer: true }),
    ...(af.length ? [karKop(af.length), ...perGroep(af, { kar: true })] : []),
  ];
}
function perGroep(items, { groepKiezer = false, kar = false } = {}) {
  const groepen = sjabloon.groepen.map(() => []);
  const los = [];
  for (const item of items) {
    const a = zoekArtikel(item.naam);
    if (a) groepen[a.groep].push({ item, plek: a.plek });
    else los.push(item);
  }
  return [
    ...(los.length ? [groepBlok("Nog zonder groep", los, { groepKiezer, kar })] : []),
    ...sjabloon.groepen.flatMap((g, gi) => groepen[gi].length
      ? [groepBlok(g.naam, groepen[gi].sort((x, y) => x.plek - y.plek).map((x) => x.item), { kar })] : []),
  ];
}
function karKop(aantal) {
  return el("div", { class: "bs-karkop" }, el("span", {}, "In de kar"), el("span", { class: "bs-aantal" }, String(aantal)));
}
function groepBlok(naam, items, { groepKiezer = false, kar = false } = {}) {
  return el("section", { class: "bs-groep" + (kar ? " kar" : "") },
    el("div", { class: "bs-groepkop" }, el("span", {}, naam), el("span", { class: "bs-aantal" }, String(items.length))),
    el("ul", { class: "bs-rijen" }, ...items.map((i) => rij(i, { groepKiezer }))));
}

// Kiezen: het hele sjabloon als knopjes; oranje = op de lijst.
// Los artikel in "Sjabloon tonen": tik = groep kiezen (of van de lijst halen), niet meteen weghalen.
function losChip(item) {
  return el("label", { class: "bs-chip bs-loschip " + (item.af ? "af" : "gekozen"), title: "Groep kiezen" },
    item.naam, el("span", { class: "bs-pijl", "aria-hidden": "true" }, "▾"),
    el("select", {
      "aria-label": `Groep voor ${item.naam}`,
      onchange: (e) => {
        const v = e.target.value;
        if (v === "weg") haalWeg((i) => i.id === item.id, `${item.naam} weggehaald`);
        else if (v !== "") inSjabloon(item, Number(v));
      },
    }, el("option", { value: "" }, "Groep kiezen…"), ...sjabloon.groepen.map((g, gi) => el("option", { value: String(gi) }, g.naam)),
      el("option", { value: "weg" }, "Van de lijst halen")));
}
function kiesLijst() {
  const los = lijst.items.filter((i) => !zoekArtikel(i.naam));
  const chip = (naam) => {
    const item = opLijst(naam);
    return el("button", {
      type: "button", class: "bs-chip" + (item ? (item.af ? " af" : " gekozen") : ""), "aria-pressed": String(!!item && !item.af),
      onclick: () => kies(naam),
    }, naam);
  };
  const blok = (naam, namen) => {
    const gekozen = namen.filter((n) => opLijst(n) && !opLijst(n).af).length;
    return el("section", { class: "bs-groep" },
      el("div", { class: "bs-groepkop" }, el("span", {}, naam), el("span", { class: "bs-aantal" }, gekozen ? String(gekozen) : "")),
      el("div", { class: "bs-chips" }, ...namen.map(chip)));
  };
  const blokken = [
    ...(los.length ? [el("section", { class: "bs-groep" },
      el("div", { class: "bs-groepkop" }, el("span", {}, "Nog zonder groep"), el("span", { class: "bs-aantal" }, String(los.filter((i) => !i.af).length || ""))),
      el("div", { class: "bs-chips" }, ...los.map(losChip)))] : []),
    ...sjabloon.groepen.filter((g) => g.artikelen.length).map((g) => blok(g.naam, g.artikelen)),
  ];
  if (!aantalArtikelen()) {
    blokken.push(leeg("Je sjabloon heeft nog geen artikelen.", el("br"), "Kopieer je lijst (## Groep, - Artikel) en plak hem hier.",
      el("div", { class: "knoppen midden" }, el("button", { type: "button", class: "knop accent", onclick: () => openTekst({ plak: true }) }, "Sjabloon plakken"))));
  }
  return blokken;
}

// Bewerken: per groep de naam en de artikelen, met ↑ ↓ ✕ (zoals de volgorde van de boeken).
function bewerkLijst() {
  const groepen = sjabloon.groepen;
  const pijl = (stap, uit, focus, label, bijKlik) => el("button", {
    type: "button", class: "knop", title: stap < 0 ? "Omhoog" : "Omlaag", "aria-label": `${label} ${stap < 0 ? "omhoog" : "omlaag"}`,
    "data-focus": focus, disabled: uit, onclick: bijKlik,
  }, stap < 0 ? "↑" : "↓");
  const weg = (label, bijKlik) => el("button", { type: "button", class: "knop weg", title: "Weghalen", "aria-label": `${label} weghalen`, onclick: bijKlik }, "✕");
  const laatsteGroep = groepen.length - 1;
  return [
    ...groepen.map((g, gi) => el("section", { class: "bs-groep bs-bewerk" },
      el("div", { class: "sorteerrij bs-groepnaam" },
        el("input", { class: "tekst", value: g.naam, "aria-label": "Naam van de groep", enterkeyhint: "done", onchange: (e) => hernoemGroep(gi, e.target.value), onkeydown: entertoets }),
        pijl(-1, gi === 0, `g${gi}↑`, g.naam, () => verplaatsGroep(gi, -1)),
        pijl(1, gi === laatsteGroep, `g${gi}↓`, g.naam, () => verplaatsGroep(gi, 1)),
        weg(g.naam, () => wijzigSjabloon(() => groepen.splice(gi, 1), `Groep ${g.naam} weggehaald`))),
      ...g.artikelen.map((a, ai) => el("div", { class: "sorteerrij" },
        el("input", { class: "tekst", value: a, "aria-label": "Artikel", enterkeyhint: "done", onchange: (e) => hernoemArtikel(gi, ai, e.target.value), onkeydown: entertoets }),
        pijl(-1, gi === 0 && ai === 0, `a${gi}.${ai}↑`, a, () => verplaatsArtikel(gi, ai, -1)),
        pijl(1, gi === laatsteGroep && ai === g.artikelen.length - 1, `a${gi}.${ai}↓`, a, () => verplaatsArtikel(gi, ai, 1)),
        weg(a, () => wijzigSjabloon(() => g.artikelen.splice(ai, 1), `${a} weggehaald`)))),
      plusVeld(`+ Artikel in ${g.naam}`, `n${gi}`, (naam) => nieuwArtikel(gi, naam)))),
    el("section", { class: "bs-groep" }, plusVeld("+ Nieuwe groep", "groep", (naam) => {
      const n = hoofdletter(schoon(naam));
      if (!n) return false;
      wijzigSjabloon(() => groepen.push({ naam: n, artikelen: [] }));
      return true;
    })),
    el("section", { class: "bs-groep bs-bewerk" },
      el("div", { class: "bs-groepkop" }, el("span", {}, NOOIT)),
      el("p", { class: "uitleg" }, "Namen en woorden die nooit in de voorstellen komen als je plakt of een foto kiest, bijv. de namen in de app-groep."),
      ...leesNegeer().map((w) => el("div", { class: "sorteerrij" }, el("span", { class: "tekst" }, w),
        weg(w, () => { zetNegeer(leesNegeer().filter((x) => x !== w)); render(); }))),
      plusVeld("+ Naam of woord", "negeer", (w) => {
        if (!schoon(w)) return false;
        zetNegeer([...leesNegeer(), w]);
        render();
        return true;
      })),
  ];
}
// Enter in een naamveld = klaar (bewaart via "change").
function entertoets(e) {
  if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
}
// Veld om iets toe te voegen; na Enter blijft het actief (ook na het opnieuw tekenen), voor het volgende.
function plusVeld(label, id, bijToevoegen) {
  const invoer = el("input", { placeholder: label, "aria-label": label, enterkeyhint: "done", "data-plus": id, autocomplete: "off" });
  return el("form", {
    class: "bs-plus",
    onsubmit: (e) => {
      e.preventDefault();
      if (!bijToevoegen(invoer.value)) return;
      document.querySelector(`#bsLijst [data-plus="${id}"]`)?.focus();
    },
  }, invoer);
}

// Notitie (snelmenu 🛒) op de lijst: elke regel een artikel (komma's splitsen ook), zonder voorbeeld.
// herstel() zet de lijst terug zoals hij was (voor "Ongedaan maken").
export function zetOpBoodschappenlijst(tekst) {
  const voor = kloon(lijst.items);
  const { erbij, alGehad } = voegToe(kandidaten(tekst).map((k) => k.naam));
  return { erbij, alGehad, herstel: () => { lijst.items = voor; bewaarLijst(); render(); } };
}

// ── Openen en sluiten ──────────────────────────────────────────
export function openBoodschappen() {
  if (boodschappenOpen()) return;
  document.activeElement?.blur?.(); // de notitie verliest de focus; typen gaat niet meer onzichtbaar de notitie in
  document.body.classList.add("boodschappen-open");
  $("#btnBoodschappen").setAttribute("aria-pressed", "true");
  $(".bar .titel").textContent = "Boodschappen";
  bewerken = false;
  lijst.open = true;
  lijst.gezien = Date.now();
  bewaarLijst();
  bijOpenen();
  render();
  $("#bsLijst").scrollTop = 0;
  if (matchMedia("(pointer: fine)").matches) $("#bsNieuw").focus(); // op de telefoon geen toetsenbord ongevraagd
}
export function sluitBoodschappen() {
  if (!boodschappenOpen()) return;
  document.body.classList.remove("boodschappen-open");
  $("#btnBoodschappen").setAttribute("aria-pressed", "false");
  $(".bar .titel").textContent = "Aantekeningen";
  bewerken = false;
  lijst.open = false;
  bewaarLijst();
  bijSluiten();
}

// ── Toevoegen uit WhatsApp: plakken of een foto ────────────────
// WhatsApp kopieert meerdere berichten als "[10-12-2026 17:23:05] Naam: tekst"; Livetekst en tekstherkenning
// geven regels met tijden ("Melk 17:23 ✓✓"), namen en knoppen. Wat geen artikel lijkt, valt weg of staat uit.
const WA_KOP = /^\[?\d{1,4}[-./]\d{1,2}[-./]\d{1,4},?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[ap]\.?m\.?)?\]?\s*(?:-\s*)?(?:[^:\n]{1,60}?:\s+)?/i;
const RUIS = new RegExp("^(?:<?(?:media|afbeelding|video|audio|gif|sticker)s? weggelaten>?|dit bericht is verwijderd|je hebt dit bericht verwijderd"
  + "|berichten en gesprekken zijn end-to-end.*|.*\\b(?:heeft|hebt|is) .*\\b(?:toegevoegd|verwijderd|verlaten|gewijzigd|aangemaakt)\\b.*"
  + "|vandaag|gisteren|typ een bericht|bericht|online|aan het typen.*|laatst gezien.*|tik hier voor groepsinfo|groepsinfo"
  + "|(?:maan|dins|woens|donder|vrij|zater|zon)dag|\\d{1,2} \\p{L}+ \\d{4}|\\d{1,2}[-./]\\d{1,2}[-./]\\d{2,4})$", "iu");
const OPVULLING_VOOR = /^(?:(?:nog|ook|graag|even|en|wil iemand|kan iemand|kun je|kunnen jullie|halen|kopen)\s+)+/i;
const OPVULLING_NA = /\s+(?:(?:is|zijn)\s+op|graag|aub|a\.u\.b\.?|pls|please|nodig|halen|kopen|meenemen|en|of)$/i;
// Datums zoals WhatsApp ze boven de berichten zet: "Vr 4 dec", "vrijdag 4 december 2026", "4 dec", "4-12".
const DAGEN = "ma|di|wo|do|vr|za|zo|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag";
const MAANDEN = "jan|januari|feb|februari|mrt|maart|apr|april|mei|jun|juni|jul|juli|aug|augustus|sep|sept|september|okt|oktober|nov|november|dec|december";
const DATUM = new RegExp(`^(?:(?:${DAGEN})\\.?,?\\s*)?(?:\\d{1,2}\\s*(?:${MAANDEN})\\.?(?:\\s+\\d{4})?|\\d{1,2}[-./]\\d{1,2}(?:[-./]\\d{2,4})?)$|^(?:${DAGEN})\\.?$`, "i");
// Losse woorden die nooit een artikel zijn
const LOS = new Set(["en", "of", "ok", "oke", "oké", "ja", "nee", "de", "het", "een", "ik", "jij", "wij", "ook", "nog", "top", "prima",
  "super", "thanks", "dank", "bedankt", "dankje", "dankjewel", "graag", "goed", "lekker", "haha", "hoi", "hey",
  "boodschappen", "boodschappenlijst"].map((w) => w.replace(/é/g, "e")));

function schoonDeel(s) {
  let d = s
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, " ")
    .replace(/(^|\s)[^\p{L}\p{N}\s]+(?=\s|$)/gu, " ") // losse tekens, bijv. "£" waar een emoji stond
    .replace(/\s+\d{1,2}[:.]\d{2}\s*[✓✔√]*\s*$/u, "") // tijd achter een bericht
    .replace(/^\s*(?:(?:[-*+•·▪◦>|]|\d+[.)]|\[[ xX]?\])\s*)+/u, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/gu, "")
    .replace(/[.!?:;,]+$/u, "");
  d = schoon(d).replace(OPVULLING_VOOR, "").replace(OPVULLING_NA, "");
  return schoon(d);
}

// Tekst → voorstellen: [{ naam, groep, bekend, aan }]
function kandidaten(tekst, { foto = false } = {}) {
  const ruis = new Set(leesRuis());
  const negeer = new Set(leesNegeer().map(sleutel));
  const weg = (s) => !s || DATUM.test(s) || LOS.has(sleutel(s)) || negeer.has(sleutel(s));
  const uit = [];
  const gezien = new Set();
  for (let regel of tekst.replace(/\r\n?/g, "\n").replace(/[\u200e\u200f\u202a-\u202e]/g, "").split("\n")) {
    regel = schoon(regel.replace(WA_KOP, ""));
    if (!regel || RUIS.test(regel) || weg(regel) || /^#{1,6}\s/.test(regel) || /^~/.test(regel) || /^\+?\d[\d\s()-]{7,}$/.test(regel)) continue;
    if (/^\d{1,2}[:.]\d{2}\b/.test(regel) && !/\p{L}{2}/u.test(regel.slice(5))) continue; // alleen een tijd
    const heel = schoonDeel(regel);
    let delen;
    if (zoekArtikel(heel)) delen = [heel];
    else {
      delen = regel.split(/\s*[,;]\s*|\s+[+&]\s+/).map(schoonDeel);
      // "melk en eieren": alleen splitsen als elk stuk in het sjabloon staat
      delen = delen.flatMap((d) => {
        const stukken = d.split(/\s+en\s+/i).map(schoonDeel);
        return stukken.length > 1 && stukken.every((s) => zoekArtikel(s)) ? stukken : [d];
      });
    }
    for (const deel of delen) {
      const letters = (deel.match(/\p{L}/gu) || []).length;
      if (letters < 2 || weg(deel)) continue;
      const woorden = deel.split(" ").length;
      const artikel = zoekArtikel(deel) || (woorden >= 3 ? artikelInZin(deel) : null);
      const naam = artikel?.naam || hoofdletter(deel);
      const uitZin = !!artikel && sleutel(artikel.naam) !== sleutel(deel) && woordsleutel(artikel.naam) !== woordsleutel(deel);
      if (gezien.has(sleutel(naam))) continue;
      gezien.add(sleutel(naam));
      const item = opLijst(naam);
      const netjes = letters / naam.replace(/\s/g, "").length >= 0.75;
      const lijktArtikel = !!artikel || (naam.length <= 40 && woorden <= (foto ? 4 : 6) && (!foto || netjes));
      const eerderUit = !artikel && ruis.has(sleutel(naam));
      uit.push({
        naam, groep: artikel ? sjabloon.groepen[artikel.groep].naam : "", uit: uitZin ? deel : "",
        al: !!item && !item.af, weer: !!item && item.af, eerderUit, bekend: !!artikel,
        aan: lijktArtikel && !(item && !item.af) && !eerderUit,
      });
    }
  }
  return uit;
}

const dlgImport = () => $("#dlgBsImport");
function toonImport({ titel, bezig = "", fout = "", voorstellen = null }) {
  const dlg = dlgImport();
  $("#bsImportTitel").textContent = titel;
  const uitleg = $("#bsImportUitleg");
  uitleg.textContent = fout || bezig || (voorstellen?.length
    ? "Vink aan wat op de lijst moet. Tik op een naam om hem te verbeteren."
    : "Geen artikelen gevonden.");
  uitleg.classList.toggle("fout", !!fout);
  $("#bsImportVoortgang").hidden = !bezig;
  const doel = $("#bsImportLijst");
  doel.replaceChildren(...(voorstellen || []).map((v) => el("label", {
    class: "bs-kandidaat" + (v.al ? " al" : ""), "data-sleutel": sleutel(v.naam), "data-bekend": v.bekend ? "1" : "", "data-al": v.al ? "1" : "",
  },
    el("input", { type: "checkbox", checked: v.aan, onchange: telImport }),
    el("span", { class: "bs-kandidaat-tekst" },
      el("input", { type: "text", class: "naam", value: v.naam, "aria-label": "Artikel", autocomplete: "off", enterkeyhint: "done" }),
      el("small", {}, (v.al ? "staat al op de lijst" : v.weer ? `afgevinkt, weer nodig${v.groep ? " · " + v.groep : ""}`
        : v.eerderUit ? "eerder uitgevinkt" : v.groep || "nieuw, nog zonder groep")
        + (v.uit ? ` · uit: ‘${v.uit}’` : ""))),
    ...(v.bekend ? [] : [el("button", {
      type: "button", class: "bs-nooit", title: "Nooit meer voorstellen", "aria-label": `${v.naam} nooit meer voorstellen`,
      onclick: (e) => { e.preventDefault(); zetNegeer([...leesNegeer(), v.naam]); e.currentTarget.closest(".bs-kandidaat").remove(); telImport(); },
    }, "Nooit")]))));
  $("#bsImportKnoppen").hidden = !voorstellen?.length;
  telImport();
  if (!dlg.open) dlg.showModal();
}
function telImport() {
  const n = [...document.querySelectorAll("#bsImportLijst input[type=checkbox]")].filter((i) => i.checked).length;
  $("#bsImportOk").textContent = n ? `Toevoegen (${n})` : "Toevoegen";
  $("#bsImportOk").disabled = !n;
}
// Wat je uitvinkt (en niet in het sjabloon staat), staat de volgende keer meteen uit: zo hoef je de namen
// uit de app-groep maar één keer uit te zetten. Vink je het later wel aan, dan valt het weer uit deze lijst.
const leesRuis = () => { const r = lees(SLEUTEL.ruis); return Array.isArray(r) ? r.filter((x) => typeof x === "string") : []; };
function onthoudRuis(rijen) {
  const ruis = new Set(leesRuis());
  for (const r of rijen) {
    if (r.dataset.bekend || r.dataset.al) continue;
    if (r.querySelector("input[type=checkbox]").checked) ruis.delete(r.dataset.sleutel);
    else ruis.add(r.dataset.sleutel);
  }
  schrijf(SLEUTEL.ruis, [...ruis].slice(-200));
}
function voegImportToe() {
  const rijen = [...document.querySelectorAll("#bsImportLijst .bs-kandidaat")];
  onthoudRuis(rijen);
  const namen = rijen
    .filter((r) => r.querySelector("input[type=checkbox]").checked)
    .map((r) => r.querySelector("input.naam").value);
  const { erbij, alGehad } = voegToe(namen);
  toast(`${erbij} ${erbij === 1 ? "artikel" : "artikelen"} op de lijst${alGehad ? ` (${alGehad} stond${alGehad === 1 ? "" : "en"} er al op)` : ""}`);
}

// Staat er een afbeelding op het klembord (bijv. een screenshot via "Kopieer en verwijder"), dan wordt die
// gelezen zoals bij de fotoknop; anders de tekst.
async function plakUitKlembord() {
  let tekst = "";
  let beeld = null;
  try {
    if (navigator.clipboard.read) {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) { beeld = await item.getType(type); break; }
        if (item.types.includes("text/plain")) { tekst = await (await item.getType("text/plain")).text(); break; }
      }
    } else tekst = await navigator.clipboard.readText();
  } catch (e) {
    if (e?.name === "NotAllowedError") return toast("Geen toegang tot het klembord");
    try { tekst = await navigator.clipboard.readText(); } catch { return toast("Geen toegang tot het klembord"); }
  }
  if (beeld) return leesFoto(beeld);
  if (!tekst.trim()) return toast("Het klembord is leeg");
  toonImport({ titel: "Van het klembord", voorstellen: kandidaten(tekst) });
}

// Tesseract (gratis tekstherkenning in de browser) pas laden als je een foto kiest: ±5 MB, alleen met internet.
let tesseractLaden = null;
function laadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return (tesseractLaden ??= new Promise((ok, fout) => {
    const s = el("script", { src: TESSERACT, integrity: TESSERACT_CONTROLE, crossorigin: "anonymous" });
    s.onload = () => ok(window.Tesseract);
    s.onerror = () => { tesseractLaden = null; s.remove(); fout(new Error("laden mislukt")); };
    document.head.append(s);
  }));
}
// Grijs maken en een donkere achtergrond (WhatsApp in donkere modus) omkeren: dat leest beter.
async function bereidVoor(bestand) {
  const url = URL.createObjectURL(bestand);
  try {
    const beeld = await new Promise((ok, fout) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => fout(new Error("geen afbeelding"));
      img.src = url;
    });
    const schaal = Math.min(1, 2400 / Math.max(beeld.naturalWidth, beeld.naturalHeight));
    const canvas = el("canvas", { width: Math.round(beeld.naturalWidth * schaal), height: Math.round(beeld.naturalHeight * schaal) });
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(beeld, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const p = data.data;
    let som = 0;
    for (let i = 0; i < p.length; i += 4) {
      const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      p[i] = p[i + 1] = p[i + 2] = g;
      som += g;
    }
    if (som / (p.length / 4) < 110) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i];
    ctx.putImageData(data, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function leesFoto(bestand) {
  const titel = "Uit een foto";
  toonImport({ titel, bezig: "Tekstherkenning laden… (de eerste keer ±5 MB)" });
  const voortgang = $("#bsImportVoortgang");
  voortgang.removeAttribute("value");
  let worker = null;
  try {
    const [Tesseract, beeld] = await Promise.all([laadTesseract(), bereidVoor(bestand)]);
    worker = await Tesseract.createWorker("nld", 1, {
      logger: (m) => {
        if (m.status !== "recognizing text" || !dlgImport().open) return;
        $("#bsImportUitleg").textContent = "Tekst lezen…";
        voortgang.value = m.progress;
      },
    });
    // Modus 11 ("verspreide tekst") leest de losse berichtjes het best; de gewone modus zag de staartjes
    // van letters als p en g als extra regels.
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    const { data } = await worker.recognize(beeld);
    if (!dlgImport().open) return; // intussen geannuleerd
    toonImport({ titel, voorstellen: kandidaten(data.text || "", { foto: true }) });
  } catch (e) {
    if (!dlgImport().open) return;
    const fout = e?.message === "geen afbeelding" ? "Dit bestand kan ik niet als afbeelding openen."
      : navigator.onLine ? "Tekst herkennen lukte niet. Probeer het nog eens, of kopieer de tekst met Livetekst en tik op Plakken."
      : "Tekst herkennen werkt alleen met internet. Kopieer de tekst anders met Livetekst en tik op Plakken.";
    toonImport({ titel, fout });
  } finally {
    worker?.terminate();
  }
}

// ── Sjabloon als tekst: dialoog ────────────────────────────────
async function openTekst({ plak = false } = {}) {
  const dlg = $("#dlgSjabloon");
  const veld = $("#bsSjabloonTekst");
  veld.value = aantalArtikelen() ? alsTekst() : "";
  $("#bsSjabloonFout").textContent = "";
  if (plak) await plakSjabloon();
  dlg.showModal();
}
async function plakSjabloon() {
  try {
    const tekst = await navigator.clipboard.readText();
    if (tekst.trim()) $("#bsSjabloonTekst").value = tekst;
    else $("#bsSjabloonFout").textContent = "Het klembord is leeg. Plak je lijst hieronder met de hand.";
  } catch {
    $("#bsSjabloonFout").textContent = "Geen toegang tot het klembord. Plak je lijst hieronder met de hand.";
  }
}

// ── Start ──────────────────────────────────────────────────────
export function startBoodschappen(opties) {
  ({ toast, bijOpenen, bijSluiten } = { ...{ toast, bijOpenen, bijSluiten }, ...opties });
  indexeer();

  $("#btnBoodschappen").addEventListener("click", () => (boodschappenOpen() ? sluitBoodschappen() : openBoodschappen()));
  document.querySelectorAll("#bsWeergave button").forEach((b) => b.addEventListener("click", () => {
    lijst.weergave = b.dataset.weergave;
    bewerken = false;
    bewaarLijst();
    render();
    $("#bsLijst").scrollTop = 0;
  }));
  $("#bsInvoer").addEventListener("submit", (e) => {
    e.preventDefault();
    voegToeVanInvoer($("#bsNieuw").value);
  });
  // Enter of het blauwe vinkje: zelf afhandelen, de iPhone verstuurt het formulier niet altijd.
  $("#bsNieuw").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    voegToeVanInvoer(e.target.value);
  });
  $("#bsNieuw").addEventListener("input", toonVoorstel);
  $("#bsPlak").addEventListener("click", plakUitKlembord);
  $("#bsFoto").addEventListener("click", () => $("#bsFotoBestand").click());
  $("#bsFotoBestand").addEventListener("change", (e) => {
    const bestand = e.target.files?.[0];
    e.target.value = "";
    if (bestand) leesFoto(bestand);
  });
  $("#bsImportAlles").addEventListener("click", () => {
    document.querySelectorAll("#bsImportLijst input[type=checkbox]").forEach((i) => { i.checked = true; });
    telImport();
  });
  $("#bsImportNiets").addEventListener("click", () => {
    document.querySelectorAll("#bsImportLijst input[type=checkbox]").forEach((i) => { i.checked = false; });
    telImport();
  });
  // Enter in een naamveld van de import mag het formulier niet versturen
  $("#bsImportLijst").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("input.naam")) { e.preventDefault(); e.target.blur(); }
  });
  $("#frmBsImport").addEventListener("submit", (e) => {
    if (e.submitter?.value === "ok") voegImportToe();
  });
  // Winkelvolgorde: gekozen groepen in het sjabloon zetten, dan sorteren (samen terug te draaien).
  $("#frmBsGroep").addEventListener("submit", (e) => {
    if (e.submitter?.value !== "ok") return;
    const voor = kloon(sjabloon);
    let n = 0;
    for (const r of document.querySelectorAll("#bsGroepLijst .bs-kandidaat")) {
      const v = r.querySelector("select").value;
      if (v === "" || zoekArtikel(r.dataset.naam)) continue;
      zetInGroep(Number(v), r.dataset.naam);
      n++;
    }
    if (n) bewaarSjabloon();
    sorteer(n ? voor : null);
  });
  $("#btnSjabloonPlak").addEventListener("click", plakSjabloon);
  $("#btnSjabloonKopieer").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#bsSjabloonTekst").value);
      toast("Sjabloon gekopieerd");
    } catch {
      toast("Kopiëren lukt niet");
    }
  });
  $("#frmSjabloon").addEventListener("submit", (e) => {
    if (e.submitter?.value !== "opslaan") return;
    const { groepen, negeer } = leesTekst($("#bsSjabloonTekst").value);
    if (!groepen.length) {
      e.preventDefault();
      $("#bsSjabloonFout").textContent = "Geen groepen of artikelen gevonden. Begin een groep met ## en een artikel met -.";
      return;
    }
    const aantal = groepen.reduce((n, g) => n + g.artikelen.length, 0);
    if (negeer) zetNegeer(negeer);
    wijzigSjabloon(() => { sjabloon = { groepen }; }, `Sjabloon bewaard: ${groepen.length} groepen, ${aantal} artikelen`);
  });

  // Bijhouden wanneer je de lijst voor het laatst zag: kom je binnen een uur terug (bijv. na een
  // ander app in de winkel, of als iOS de app heeft afgesloten), dan staat de lijst er weer.
  const onthoud = () => { if (boodschappenOpen()) { lijst.gezien = Date.now(); bewaarLijst(); } };
  document.addEventListener("visibilitychange", () => { if (document.hidden) onthoud(); });
  window.addEventListener("pagehide", onthoud);
  // Een tweede venster houdt dezelfde lijst bij.
  window.addEventListener("storage", (e) => {
    if (e.key === SLEUTEL.lijst) { lijst.items = leesLijst().items; render(); }
    if (e.key === SLEUTEL.sjabloon) { sjabloon = leesSjabloon(); indexeer(); render(); }
    if (e.key === SLEUTEL.negeer && bewerken) render();
  });

  if (lijst.open && Date.now() - lijst.gezien < UUR) openBoodschappen();
  else { lijst.open = false; teller(); }
}
