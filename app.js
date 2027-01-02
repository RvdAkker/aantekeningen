// Het invoerveld is CodeMirror 6 (dezelfde editor als Obsidian), als één bundel in vendor/ (zie vendor/bron).
import {
  EditorState, StateField, EditorView, Decoration, keymap, placeholder,
  history, historyKeymap, standardKeymap, insertNewline,
} from "./vendor/codemirror.js";
// Boodschappenlijst: eigen scherm in een eigen bestand (🛒 in de balk).
import { startBoodschappen, boodschappenOpen, sluitBoodschappen, zetOpBoodschappenlijst } from "./boodschappen.js";
// Van notitie naar Obsidian: opdracht maken, en die als URI of rechtstreeks in de kluis (eigen bestand, zonder scherm).
import { maakOpdracht, opdrachtAchteraan, uriVan, zetInKluis, zonderVragen, tijd, twee, stempel } from "./doorzetten.js";
import { enterInLijst } from "./lijsten.js";

// Aantekeningen — tijdelijke inbox die notities via Advanced URI doorzet naar Obsidian.
// Alles blijft lokaal in deze browser (localStorage); er is bewust geen synchronisatie.
// Er zijn twee plekken: de inbox en de prullenmand. Wat langer dan 30 dagen in de
// prullenmand ligt, wordt automatisch verwijderd.

// De sleutels heten nog "klad.*" (de eerste naam van de app); zo blijven bestaande notities bewaard.
const SLEUTEL = {
  notities: "klad.notities",
  huidig: "klad.huidig",
  instellingen: "klad.instellingen",
  weergave: "klad.weergave",
  leeslijst: "klad.leeslijst",
  snelmenu: "klad.snelmenu", // namen van de acties in het snelmenu
  boekvolgorde: "klad.boekvolgorde", // paden van de boeken in de eigen volgorde
  thema: "klad.thema", // "licht" of "donker" (gewone tekst, ook gelezen in <head>); leeg = systeem volgen
};
const DAG = 24 * 60 * 60 * 1000;
const BEWAARDAGEN = 30;

// De brug naar de echte app (native/brug.js); in de webapp bestaat hij niet.
const echteApp = window.aantekeningenApp ?? null;

// ── Standaardacties ────────────────────────────────────────────
// template   → Templater-commando "Create <template>" (Templater-instellingen › Template hotkeys);
//              de notitietekst gaat mee als parameter "text", plus eventuele "extra"-parameters.
// dagnotitie → elke regel wordt "- HH:mm: regel" onder de kop "kop" in de dagnotitie van vandaag.
// notitie    → nieuw bestand in "map" (eerste regel = bestandsnaam, de rest = inhoud),
//              met onderaan een wikilink naar "link" (één naam of een lijst).
// Notitie in de kluis met de knop die de leeslijst naar het klembord kopieert
const LEESLIJST_NOTITIE = "_DASHBOARD_/📚 Leeslijst voor Aantekeningen.md";
const TEMPLATES = "x/0.templates/";
const TAAK = TEMPLATES + "taken/✅ Taak.md";
const REFERENTIES = "2. Kennis/1.🗄️referenties";
// Een leeg veld "geconsumeerd" betekent in de kluis "onderhanden"; iets wat je snel noteert, heb je nog niet gelezen of gezien.
const NOG_NIET = { geconsumeerd: "false" };
const STANDAARD_ACTIES = [
  { groep: "Inbox en dagnotitie", naam: "Inbox (+)", icoon: "📥", alleenIcoon: true, soort: "notitie", map: "+" },
  { groep: "Inbox en dagnotitie", naam: "Dankbaar", icoon: "❤️", alleenIcoon: true, soort: "dagnotitie", kop: "Vandaag ben ik dankbaar voor" },
  { groep: "Inbox en dagnotitie", naam: "Reflectie", icoon: "🟠", alleenIcoon: true, soort: "dagnotitie", kop: "Reflecties" },
  { groep: "Inbox en dagnotitie", naam: "Aantekening", icoon: "⛔️", alleenIcoon: true, soort: "dagnotitie", kop: "LOG" },
  { groep: "Taken", naam: "Taak", icoon: "✅", alleenIcoon: true, soort: "template", template: TAAK },
  { groep: "Taken", naam: "Telefoon", icoon: "📞", alleenIcoon: true, soort: "template", template: TAAK, extra: { context: "telefoon", prio: "4", snel: "ja" } },
  { groep: "Taken", naam: "Bericht", icoon: "💬", alleenIcoon: true, soort: "template", template: TAAK, extra: { context: "bericht", prio: "4", snel: "ja" } },
  { groep: "Taken", naam: "Nadenken", icoon: "🐔", alleenIcoon: true, soort: "template", template: TAAK, extra: { context: "nadenken", prio: "4", snel: "ja" } },
  { groep: "Taken", naam: "Opvolgen", icoon: "⬇️", alleenIcoon: true, soort: "template", template: TAAK, extra: { context: "opvolgen", prio: "4", snel: "ja" } },
  { groep: "Taken", naam: "Must-do", icoon: "👊", alleenIcoon: true, nieuweRij: true, soort: "template", template: TAAK, extra: { prio: "1", snel: "ja" } },
  { groep: "Taken", naam: "Wanna-do", icoon: "💪", alleenIcoon: true, soort: "template", template: TAAK, extra: { prio: "2", snel: "ja" } },
  { groep: "Taken", naam: "Should-do", icoon: "👍", alleenIcoon: true, soort: "template", template: TAAK, extra: { prio: "3", snel: "ja" } },
  { groep: "Management", naam: "Telefoongesprek", icoon: "☎️", alleenIcoon: true, soort: "template", template: TEMPLATES + "📅 Telefoongesprek.md" },
  { groep: "Management", naam: "Overleg", icoon: "🖥️", alleenIcoon: true, soort: "template", template: TEMPLATES + "📅 Overleg.md" },
  { groep: "Management", naam: "Bijeenkomst", icoon: "👥", alleenIcoon: true, soort: "template", template: TEMPLATES + "📅 Bijeenkomst.md" },
  { groep: "Management", naam: "Ooit-misschien", icoon: "🌱", alleenIcoon: true, soort: "template", template: TEMPLATES + "taken/🌱 Ooit-misschien.md" },
  { groep: "Kennis", naam: "Persoon", icoon: "👤", alleenIcoon: true, soort: "template", template: TEMPLATES + "👤 Persoon.md" },
  { groep: "Kennis", naam: "Organisatie", icoon: "🏛️", alleenIcoon: true, soort: "template", template: TEMPLATES + "🏛️ Organisatie.md" },
  { groep: "Kennis", naam: "Boek", icoon: "📗", alleenIcoon: true, soort: "template", template: TEMPLATES + "📗 Boek.md", alsLeeg: NOG_NIET },
  { groep: "Kennis", naam: "Film/serie", icoon: "🎬", alleenIcoon: true, soort: "template", template: TEMPLATES + "🎬 Film, serie, docu of show.md", alsLeeg: NOG_NIET },
  { groep: "Kennis", naam: "Podcast", icoon: "🎙️", alleenIcoon: true, soort: "template", template: TEMPLATES + "🎙️ Podcast.md", alsLeeg: NOG_NIET },
  { groep: "Kennis", naam: "Locatie", icoon: "📍", alleenIcoon: true, soort: "template", template: TEMPLATES + "📍 Locatie.md", extra: { snel: "ja" } },
  { groep: "Ideeën", naam: "Goed idee", icoon: "💡", alleenIcoon: true, soort: "notitie", map: "1. Persoonlijk/6.💡ideeën", link: "⭕️ Bron - goedidee" },
  { groep: "Ideeën", naam: "Blogidee", icoon: "📄", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Bron - blogidee" },
  { groep: "Ideeën", naam: "6 word story", icoon: "6️⃣", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Sixword" },
  { groep: "Ideeën", naam: "Uitspraak", icoon: "📣", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Bron - uitspraak" },
  { groep: "Ideeën", naam: "Verlanglijst", icoon: "🎁", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Verlanglijst" },
  { groep: "Ideeën", naam: "Droom", icoon: "💭", alleenIcoon: true, soort: "template", template: TEMPLATES + "💭 Droom.md", extra: { snel: "ja" } },
  // Comedy: één knop per vorm (zonder "programma"); het template vult "comedy-vorm" met "vorm".
  ...[["bit", "Bit"], ["beat", "Beat"], ["act-out", "Act-out"], ["grap", "Grap"],
      ["oneliner", "Oneliner"], ["verhaal", "Verhaal"], ["lied", "Lied"], ["typetje", "Typetje"]].map(([vorm, naam]) =>
    ({ groep: "Comedy", naam, icoon: "🎭", alleenTekst: true, soort: "template", template: TEMPLATES + "🎭 Grap en comedy.md", extra: { vorm } })),
];
const STANDAARD_INSTELLINGEN = { kluis: "SecondBrain", nieuwNaMinuten: 2, acties: STANDAARD_ACTIES };

// ── Opslag ─────────────────────────────────────────────────────
function leesJSON(sleutel, standaard) {
  try {
    const waarde = localStorage.getItem(sleutel);
    return waarde ? JSON.parse(waarde) : standaard;
  } catch {
    return standaard;
  }
}
function schrijf(sleutel, waarde) {
  try {
    localStorage.setItem(sleutel, typeof waarde === "string" ? waarde : JSON.stringify(waarde));
  } catch (e) {
    toast("Opslaan lukt niet: " + e.message);
  }
}

let notities = leesJSON(SLEUTEL.notities, []);
let instellingen = { ...STANDAARD_INSTELLINGEN, ...leesJSON(SLEUTEL.instellingen, {}) };
let huidigId = leesJSON(SLEUTEL.huidig, null);
let tab = "inbox";
let zoekterm = "";
let verborgenSinds = null;
let bewaarTimer = null;
let teruggezet = false; // reservekopie net teruggezet: tot het herladen niets meer bewaren

function bewaar() {
  clearTimeout(bewaarTimer);
  bewaarTimer = null;
  if (teruggezet) return;
  schrijf(SLEUTEL.notities, notities);
  schrijf(SLEUTEL.huidig, JSON.stringify(huidigId));
}
function bewaarStraks() {
  clearTimeout(bewaarTimer);
  bewaarTimer = setTimeout(() => { bewaar(); ververs(); }, 400);
}

// ── Notities ───────────────────────────────────────────────────
const $ = (s) => document.querySelector(s);
const nieuwId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const vind = (id) => notities.find((n) => n.id === id);
const isLeeg = (n) => !n.tekst.trim();

function maakNieuw() {
  const nu = Date.now();
  const n = { id: nieuwId(), tekst: "", aangemaakt: nu, aangepast: nu, verwijderd: null };
  notities.push(n);
  huidigId = n.id;
  return n;
}

function huidige() {
  const n = vind(huidigId);
  return n && !n.verwijderd ? n : maakNieuw();
}

// Lege notities (behalve de huidige) en prullenmand-items ouder dan 30 dagen verdwijnen.
function opruimen() {
  const grens = Date.now() - BEWAARDAGEN * DAG;
  notities = notities.filter((n) => (n.verwijderd ? n.verwijderd > grens : n.id === huidigId || !isLeeg(n)));
}

// ── Opmaak: Markdown zoals in Obsidian ─────────────────────────
// Kopjes (# / ## / ###) krijgen hun eigen kleur, grootte en dikte, net als in Obsidian (ITS-thema);
// verder **vet**, ==arceren== en links ([[wiki]], [tekst](url), https://…). Tekens als ** blijven zichtbaar,
// gedimd. Het zijn alleen CSS-klassen (zie .md-* in style.css); de tekst zelf verandert niet.
const INLINE = /\[\[([^\]\n]+)\]\]|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()\]]+)|(\*\*|__)(?=\S)(.*?\S)\5|==(?=\S)(.*?\S)==/g;
const MD = {
  teken: Decoration.mark({ class: "md-teken" }),
  link: Decoration.mark({ class: "md-link" }),
  vet: Decoration.mark({ class: "md-vet" }),
  mark: Decoration.mark({ class: "md-mark" }),
  kop: [1, 2, 3].map((n) => Decoration.line({ class: `md-h${n}` })),
};
// t begint in het document op positie "op"; de stukken komen in "uit".
function inline(t, op, uit) {
  for (const m of t.matchAll(INLINE)) {
    const [heel, wiki, tekst, , kaal, vet, vetIn, mark] = m;
    const a = op + m.index;
    const z = a + heel.length;
    const omhul = (n, deco, binnen) => {
      uit.push(MD.teken.range(a, a + n), deco.range(a + n, z - n), MD.teken.range(z - n, z));
      if (binnen !== undefined) inline(binnen, a + n, uit);
    };
    if (wiki !== undefined) omhul(2, MD.link);
    else if (tekst !== undefined) {
      const e = a + 1 + tekst.length; // [tekst](url): alleen de tekst als link, "](url)" gedimd
      uit.push(MD.teken.range(a, a + 1), MD.link.range(a + 1, e), MD.teken.range(e, z));
      inline(tekst, a + 1, uit);
    } else if (kaal !== undefined) uit.push(MD.link.range(a, z));
    else if (vet !== undefined) omhul(vet.length, MD.vet, vetIn);
    else omhul(2, MD.mark, mark);
  }
}
function bouwOpmaak(doc) {
  const uit = [];
  for (let i = 1; i <= doc.lines; i++) {
    const regel = doc.line(i);
    const kop = /^(#{1,3})[ \t]/.exec(regel.text); // "# Titel"; "#tag" en "####" niet
    const n = kop ? kop[1].length : 0;
    if (kop) uit.push(MD.kop[n - 1].range(regel.from), MD.teken.range(regel.from, regel.from + n));
    inline(regel.text.slice(n), regel.from + n, uit);
  }
  return Decoration.set(uit, true);
}
// Voor het hele document (notities zijn kort), zodat CodeMirror de hoogte van elke regel kent.
const opmaakVeld = StateField.define({
  create: (state) => bouwOpmaak(state.doc),
  update: (deco, tr) => (tr.docChanged ? bouwOpmaak(tr.state.doc) : deco),
  provide: (veld) => EditorView.decorations.from(veld),
});

// ── Invoerveld ─────────────────────────────────────────────────
const extensies = [
  history(),
  // Enter: eerst de lijst laten doorlopen (vervolgLijst), anders een gewone nieuwe regel zonder inspringen.
  // Op iPhone/iPad laat CodeMirror de Enter eerst gewoon gebeuren (dan werkt de autocorrectie) en roept
  // daarna deze toets aan; die vervangt dan het resultaat.
  keymap.of([{ key: "Enter", run: (v) => enter(v, vervolgLijst(v) || insertNewline(v)), shift: (v) => enter(v, insertNewline(v)) }]),
  EditorView.inputHandler.of((v, van, tot, tekst) => dubbeleEnter(v, tekst)),
  keymap.of([...standardKeymap, ...historyKeymap]),
  EditorView.lineWrapping,
  placeholder("Begin met typen…"),
  opmaakVeld,
  EditorView.contentAttributes.of({
    spellcheck: "true", autocorrect: "on", autocapitalize: "sentences", "aria-label": "Notitie",
  }),
  EditorView.domEventHandlers({
    // Geen opmaak van de browser zelf (⌘I, ⌘U in Safari): de notitie is platte tekst.
    beforeinput: (e) => {
      if (!e.inputType.startsWith("format")) return false;
      e.preventDefault();
      return true;
    },
  }),
  EditorView.updateListener.of((u) => {
    if (!u.docChanged) return;
    const n = huidige();
    n.tekst = u.state.doc.toString();
    n.aangepast = Date.now();
    telTekst();
    bewaarStraks();
  }),
];
// Cursor aan het eind, net als een textarea na het zetten van de tekst (de plakknop plakt dan achteraan).
const maakState = (tekst) => EditorState.create({ doc: tekst, selection: { anchor: tekst.length }, extensions: extensies });
const view = new EditorView({ parent: $("#editor"), state: maakState("") });
const tekstVanEditor = () => view.state.doc.toString();

// Een andere notitie (of dezelfde, maar elders gewijzigd): nieuwe toestand, dus ook een nieuwe ongedaan-maken-lijst.
function toonHuidige() {
  const n = huidige();
  if (tekstVanEditor() !== n.tekst) {
    view.setState(maakState(n.tekst));
    view.scrollDOM.scrollTop = 0;
  }
  telTekst();
  ververs();
}

// Teller in de balk: "9c" met "1w" eronder (white-space: pre). Tekens = alles (ook spaties en regeleinden);
// woorden = stukken zonder spaties met minstens één letter of cijfer (een los "-" telt niet).
function telTekst() {
  const tekst = tekstVanEditor();
  const woorden = (tekst.match(/\S+/g) || []).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  $("#telling").textContent = `${[...tekst].length}c\n${woorden}w`;
}

function wissel(naar) {
  huidigId = naar;
  opruimen();
  bewaar();
  toonHuidige();
}

function nieuweNotitie() {
  sluitBoodschappen();
  const h = vind(huidigId);
  if (!(h && !h.verwijderd && isLeeg(h))) maakNieuw();
  wissel(huidigId);
  view.focus();
}

function openNotitie(id) {
  const n = vind(id);
  if (!n || n.verwijderd) return;
  sluitBoodschappen();
  wissel(id);
  if (smal()) sluitPanelen();
  view.focus();
}

function naarPrullenmand(id) {
  const n = vind(id);
  if (!n) return;
  if (isLeeg(n)) {
    notities = notities.filter((x) => x.id !== id);
  } else {
    n.verwijderd = Date.now();
  }
  if (id === huidigId) maakNieuw();
  wissel(huidigId);
  if (!isLeeg(n)) toast("Naar de prullenmand", "Ongedaan maken", () => terugzetten(id));
}

function terugzetten(id) {
  const n = vind(id);
  if (!n) return toast("Deze notitie bestaat niet meer");
  n.verwijderd = null;
  wissel(id);
  if (smal()) sluitPanelen();
}

function definitiefVerwijderen(id) {
  if (!confirm("Deze notitie definitief verwijderen? Dit kan niet ongedaan worden gemaakt.")) return;
  notities = notities.filter((n) => n.id !== id);
  bewaar();
  ververs();
}

function prullenmandLegen() {
  const aantal = notities.filter((n) => n.verwijderd).length;
  if (!aantal) return;
  const tekst = aantal === 1 ? "1 notitie" : `${aantal} notities`;
  if (!confirm(`${tekst} definitief verwijderen? Dit kan niet ongedaan worden gemaakt.`)) return;
  notities = notities.filter((n) => !n.verwijderd);
  bewaar();
  ververs();
}

// Na een pauze (app weggeklikt) begint de app met een lege notitie, net als Drafts.
function nieuwNaPauze(sinds) {
  const minuten = Number(instellingen.nieuwNaMinuten);
  const h = vind(huidigId);
  if (!minuten || minuten <= 0 || !h || h.verwijderd || isLeeg(h)) return;
  if (Date.now() - (sinds ?? h.aangepast) > minuten * 60 * 1000) {
    maakNieuw();
    wissel(huidigId);
  }
}

// ── Acties naar Obsidian ───────────────────────────────────────
function openUri(uri) {
  window.location.href = uri;
}
// In de echte app: lezen en schrijven in de gekozen kluismap (native/Aantekeningen/Kluis.swift).
const kluismap = {
  lees: (pad) => echteApp.roep("lees", { pad }),
  schrijf: (pad, tekst, oud) => echteApp.roep("schrijf", { pad, tekst, oud }),
};

function voerUit(actie) {
  const n = huidige();
  const tekst = n.tekst.trim();
  if (!tekst) return toast("De notitie is leeg");
  let opdracht;
  try {
    opdracht = maakOpdracht(actie, tekst);
  } catch (e) {
    return toast("Actie klopt niet: " + e.message);
  }
  verstuur(n, opdracht, `${actie.icoon || ""} ${actie.naam} → Obsidian`.trim());
}

// Snelmenu 🛒: de notitie op de boodschappenlijst (elke regel een artikel); de notitie gaat naar de prullenmand.
// "Ongedaan maken" zet de lijst terug en haalt de notitie terug.
function naarBoodschappen() {
  const n = huidige();
  const tekst = n.tekst.trim();
  if (!tekst) return toast("De notitie is leeg");
  const { erbij, alGehad, herstel } = zetOpBoodschappenlijst(tekst);
  if (!erbij && !alGehad) return toast("Geen artikelen gevonden in de notitie");
  const id = n.id;
  n.verwijderd = Date.now();
  maakNieuw();
  wissel(huidigId);
  if (smal()) sluitPanelen();
  toast(erbij ? `🛒 ${erbij} ${erbij === 1 ? "artikel" : "artikelen"} op de lijst` : "🛒 Stond al op de lijst",
    "Ongedaan maken", () => { herstel(); terugzetten(id); }, 4000);
}
// Doorgezet = naar de prullenmand; daar ligt de notitie nog 30 dagen als vangnet.
function verstuur(n, opdracht, melding) {
  const id = n.id;
  n.verwijderd = Date.now();
  if (echteApp) n.onderweg = true;
  maakNieuw();
  wissel(huidigId);
  if (smal()) sluitPanelen();
  const klaar = () => toast(melding, "Ongedaan maken", () => terugzetten(id));
  if (echteApp) return verstuurInApp(n, opdracht, klaar);
  openUri(uriVan(opdracht, instellingen.kluis));
  klaar();
}
// In de echte app: op de achtergrond in de kluis als dat kan, anders alsnog via Obsidian. Lukt het niet, dan komt
// de notitie terug in de inbox. "onderweg" blijft staan als iOS de app tijdens het schrijven afsluit; zie herstelOnderweg().
async function verstuurInApp(n, opdracht, klaar) {
  const aangekomen = () => { delete n.onderweg; bewaar(); };
  try {
    if (echteApp.kluis && await zetInKluis(opdracht, kluismap)) aangekomen();
    else {
      aangekomen(); // vóór het openen: daarna staat Obsidian voor en kan iOS deze app afsluiten
      await echteApp.roep("open", { uri: uriVan(opdracht, instellingen.kluis), stil: zonderVragen(opdracht) });
    }
    klaar();
  } catch (fout) {
    delete n.onderweg;
    n.verwijderd = null;
    if (isLeeg(huidige())) wissel(n.id); // al aan iets nieuws begonnen? Dan alleen terug in de inbox
    else { bewaar(); ververs(); }
    toast(`Niet doorgezet: ${fout.message}`, "", null, 7000);
  }
}
// Notities waarvan niet zeker is of ze zijn aangekomen: terug in de inbox (liever dubbel dan kwijt).
function herstelOnderweg() {
  const lijst = notities.filter((n) => n.onderweg);
  for (const n of lijst) { delete n.onderweg; n.verwijderd = null; }
  return lijst.length;
}

// Notities die via Siri of Opdrachten binnenkwamen (native/Aantekeningen/Siri.swift): naar de inbox. De app gooit ze
// pas weg als ze hier zijn opgeslagen. De notitie die open staat, blijft staan.
async function haalPostOp() {
  const post = await echteApp.roep("post").catch(() => null);
  if (!post?.length) return;
  const nieuw = post.filter((p) => !vind(p.id));
  for (const { id, tekst, t } of nieuw) notities.push({ id, tekst, aangemaakt: t, aangepast: t, verwijderd: null });
  bewaar();
  ververs();
  echteApp.roep("postOpgehaald").catch(() => {});
  if (nieuw.length) toast(`Binnengekomen: ${telNotities(nieuw)} in de inbox`);
}

// ── Boeken ─────────────────────────────────────────────────────
// De lijst komt uit Obsidian via het klembord (zie LEESLIJST_NOTITIE).
// Kiezen = de notitie als opsomming achteraan de boeknotitie zetten.
function voegToeAan(item) {
  const n = huidige();
  const tekst = n.tekst.trim();
  if (!tekst) return toast("De notitie is leeg");
  verstuur(n, opdrachtAchteraan(item.pad, tekst), `Toegevoegd aan ${item.naam}`);
}

// De eigen volgorde staat los van de lijst (klad.boekvolgorde, op pad), zodat hij blijft
// na opnieuw plakken. Boeken die er nog niet in staan, komen achteraan.
function gesorteerdeBoeken() {
  const boeken = leesJSON(SLEUTEL.leeslijst, null)?.boeken;
  if (!Array.isArray(boeken)) return [];
  const volgorde = leesJSON(SLEUTEL.boekvolgorde, []);
  const plek = new Map((Array.isArray(volgorde) ? volgorde : []).map((pad, i) => [pad, i]));
  return boeken
    .map((boek, i) => ({ boek, i }))
    .sort((a, b) => (plek.get(a.boek.pad) ?? Infinity) - (plek.get(b.boek.pad) ?? Infinity) || a.i - b.i)
    .map((x) => x.boek);
}
// De laatst aangemaakte podcasts, nieuwste eerst; die keuze maakt de notitie in de kluis. Alleen in het snelmenu.
const AANTAL_PODCASTS = 3;
function laatstePodcasts() {
  const podcasts = leesJSON(SLEUTEL.leeslijst, null)?.podcasts;
  return Array.isArray(podcasts) ? podcasts : [];
}
function verplaatsBoek(pad, stap) {
  const paden = gesorteerdeBoeken().map((b) => b.pad);
  const i = paden.indexOf(pad);
  const j = i + stap;
  if (i < 0 || j < 0 || j >= paden.length) return;
  [paden[i], paden[j]] = [paden[j], paden[i]];
  schrijf(SLEUTEL.boekvolgorde, paden);
  renderLeeslijst();
  renderActies();
  // Focus op dezelfde pijl, zodat je met het toetsenbord kunt doorschuiven.
  [...document.querySelectorAll("#leeslijst .sorteerrij .knop")]
    .find((k) => k.dataset.pad === pad && k.dataset.stap === String(stap) && !k.disabled)?.focus();
}

// Handmatig van de lijst halen, zonder te verversen in Obsidian. Staat het boek bij de
// volgende keer plakken nog in de kluis als 'nu lezen', dan komt het gewoon terug.
function verwijderBoek(pad) {
  const lijst = leesJSON(SLEUTEL.leeslijst, null);
  const boek = lijst?.boeken?.find((b) => b.pad === pad);
  if (!boek) return;
  const volgorde = gesorteerdeBoeken().map((b) => b.pad);
  schrijf(SLEUTEL.leeslijst, { ...lijst, boeken: lijst.boeken.filter((b) => b.pad !== pad) });
  schrijf(SLEUTEL.boekvolgorde, volgorde.filter((p) => p !== pad));
  renderLeeslijst();
  renderActies();
  toast(`${boek.naam} van de lijst gehaald`, "Ongedaan maken", () => {
    schrijf(SLEUTEL.leeslijst, lijst);
    schrijf(SLEUTEL.boekvolgorde, volgorde);
    renderLeeslijst();
    renderActies();
  });
}

let boekenSorteren = false;
function renderLeeslijst() {
  const lijst = leesJSON(SLEUTEL.leeslijst, null);
  $("#leeslijstDatum").textContent = lijst?.bijgewerkt ? `Bijgewerkt ${lijst.bijgewerkt}` : "";
  if (!lijst) {
    $("#leeslijst").replaceChildren(el("p", { class: "uitleg" },
      "Nog geen lijst. Tik op ‘Ververs in Obsidian’, tik daar op de kopieerknop en kom terug om ‘Plak lijst’ te kiezen."));
    return;
  }
  const boeken = gesorteerdeBoeken();
  const sorteren = boekenSorteren && boeken.length > 0;
  const kop = el("div", { class: "kopregel" }, el("h3", {}, "Boeken die ik nu lees"),
    ...(boeken.length
      ? [el("button", { class: "link", onclick: () => { boekenSorteren = !sorteren; renderLeeslijst(); } }, sorteren ? "Klaar" : "Bewerken")]
      : []));
  const pijl = (i, n, stap) =>
    el("button", {
      class: "knop", "data-pad": i.pad, "data-stap": String(stap),
      title: stap < 0 ? "Omhoog" : "Omlaag", "aria-label": `${i.naam} ${stap < 0 ? "omhoog" : "omlaag"}`,
      ...((stap < 0 ? n === 0 : n === boeken.length - 1) ? { disabled: "" } : {}),
      onclick: () => verplaatsBoek(i.pad, stap),
    }, stap < 0 ? "↑" : "↓");
  const rij = (i, n) => sorteren
    ? el("div", { class: "sorteerrij" }, el("span", { class: "tekst", title: i.naam }, i.naam), pijl(i, n, -1), pijl(i, n, 1),
        el("button", { class: "knop weg", title: "Van de lijst halen", "aria-label": `${i.naam} van de lijst halen`, onclick: () => verwijderBoek(i.pad) }, "✕"))
    : el("button", { class: "actie", title: i.naam, onclick: () => voegToeAan(i) }, el("span", { class: "tekst" }, i.naam));
  $("#leeslijst").replaceChildren(kop,
    boeken.length ? el("div", { class: "leesgroep" }, ...boeken.map(rij)) : el("p", { class: "uitleg" }, "Geen"));
}

async function plakLeeslijst() {
  let lijst = null;
  try {
    lijst = JSON.parse(await navigator.clipboard.readText());
  } catch {
    /* geen toegang of geen JSON */
  }
  if (!lijst || lijst.aantekeningen !== "leeslijst" || !Array.isArray(lijst.boeken)) {
    return toast("Op het klembord staat geen leeslijst");
  }
  const geldig = (i) => i && typeof i.naam === "string" && typeof i.pad === "string" && i.pad.endsWith(".md");
  lijst = { aantekeningen: "leeslijst", bijgewerkt: String(lijst.bijgewerkt || ""), boeken: lijst.boeken.filter(geldig),
    podcasts: (Array.isArray(lijst.podcasts) ? lijst.podcasts : []).filter(geldig).slice(0, AANTAL_PODCASTS) };
  const bekend = new Set(gesorteerdeBoeken().map((b) => b.pad));
  const nieuw = bekend.size ? lijst.boeken.filter((b) => !bekend.has(b.pad)).length : 0;
  schrijf(SLEUTEL.leeslijst, lijst);
  // Volgorde vastleggen: nieuwe boeken staan nu onderaan en blijven daar, ook na een volgende keer plakken.
  schrijf(SLEUTEL.boekvolgorde, gesorteerdeBoeken().map((b) => b.pad));
  renderLeeslijst();
  renderActies();
  toast(`Lijst bijgewerkt: ${lijst.boeken.length} boeken${nieuw ? `, ${nieuw} nieuw onderaan` : ""}${lijst.podcasts.length ? `, ${lijst.podcasts.length} podcasts` : ""}`);
}

// Het rechterpaneel toont de acties of de leeslijst.
let paneelModus = "acties";
function wisselRechts(modus) {
  const open = document.body.classList.contains("acties-open");
  if (open && paneelModus === modus) return wisselPaneel("acties");
  paneelModus = modus;
  toonModus();
  if (!open) wisselPaneel("acties");
}
function toonModus() {
  const lees = paneelModus === "leeslijst";
  $("#paneelTitel").textContent = lees ? "Boeken" : "Doorzetten naar Obsidian";
  $("#acties").hidden = lees;
  $("#voetActies").hidden = lees;
  $("#leeslijst").hidden = !lees;
  $("#voetLeeslijst").hidden = !lees;
  boekenSorteren = false;
  if (lees) renderLeeslijst();
}

// ── Weergave ───────────────────────────────────────────────────
// Smal = telefoon (ook gekanteld) of een heel smal venster: een paneel schuift over de notitie en gaat na een keuze dicht.
// Anders (Mac, en iPad ook rechtop) staan de panelen als kolommen naast de notitie en blijven ze staan. Zelfde grens in style.css.
const smalMedia = matchMedia("(max-width: 699px), (max-width: 899px) and (max-height: 499px)");
const smal = () => smalMedia.matches;
// Kolommen, maar smallere: minder knoppen naast elkaar in het actiepaneel.
const krapMedia = matchMedia("(max-width: 999px)");
const krap = () => krapMedia.matches && !smal();

function el(tag, eigenschappen = {}, ...kinderen) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschappen)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...kinderen);
  return e;
}

function wanneer(t) {
  const d = new Date(t);
  const vandaag = new Date();
  vandaag.setHours(0, 0, 0, 0);
  if (t >= vandaag.getTime()) return tijd(d);
  if (t >= vandaag.getTime() - DAG) return "gisteren " + tijd(d);
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
}

function kop(n) {
  const regels = n.tekst.split("\n").map((s) => s.trim()).filter(Boolean);
  return { titel: (regels[0] || "Lege notitie").replace(/^#+\s*/, ""), rest: regels.slice(1).join(" ") };
}

const inbox = () => notities.filter((n) => !n.verwijderd && !isLeeg(n)).sort((a, b) => b.aangepast - a.aangepast);
const prullenmand = () => notities.filter((n) => n.verwijderd).sort((a, b) => b.verwijderd - a.verwijderd);

function ververs() {
  $("#teller").textContent = inbox().length;
  if (document.body.classList.contains("lijst-open")) renderLijst();
}

function renderLijst() {
  const ul = $("#lijst");
  const voet = $("#lijstVoet");
  let items = tab === "inbox" ? inbox() : prullenmand();
  if (zoekterm) {
    const z = zoekterm.toLowerCase();
    items = items.filter((n) => n.tekst.toLowerCase().includes(z));
  }
  ul.replaceChildren(
    ...items.map((n) => {
      const { titel, rest } = kop(n);
      if (tab === "inbox") {
        return el("li", { class: "item" + (n.id === huidigId ? " huidig" : "") },
          el("button", { class: "itemtekst", onclick: () => openNotitie(n.id) },
            el("b", {}, titel), el("span", {}, `${wanneer(n.aangepast)}${rest ? " · " + rest : ""}`)),
          el("button", { class: "knop weg", title: "Naar de prullenmand", "aria-label": "Naar de prullenmand", onclick: () => naarPrullenmand(n.id) }, "🗑"));
      }
      const dagen = Math.max(0, Math.ceil((n.verwijderd + BEWAARDAGEN * DAG - Date.now()) / DAG));
      return el("li", { class: "item" },
        el("div", { class: "itemtekst" }, el("b", {}, titel), el("span", {}, `nog ${dagen} ${dagen === 1 ? "dag" : "dagen"}${rest ? " · " + rest : ""}`)),
        el("button", { class: "knop terug", onclick: () => terugzetten(n.id) }, "Terugzetten"),
        el("button", { class: "knop weg", title: "Definitief verwijderen", "aria-label": "Definitief verwijderen", onclick: () => definitiefVerwijderen(n.id) }, "✕"));
    })
  );
  if (!items.length) {
    const leeg = zoekterm ? "Niets gevonden" : tab === "inbox" ? "De inbox is leeg 🎉" : "De prullenmand is leeg";
    ul.append(el("li", { class: "leeg" }, leeg));
  }
  if (tab === "inbox") {
    const aantal = inbox().length;
    voet.replaceChildren(el("span", {}, aantal === 1 ? "1 notitie in de inbox" : `${aantal} notities in de inbox`));
  } else {
    voet.replaceChildren(
      el("span", {}, `Na ${BEWAARDAGEN} dagen automatisch verwijderd`),
      el("button", { class: "link gevaar", onclick: prullenmandLegen }, "Prullenmand legen"));
  }
}

function renderActies() {
  const groepen = new Map();
  for (const actie of instellingen.acties) {
    const g = actie.groep || "Acties";
    if (!groepen.has(g)) groepen.set(g, []);
    groepen.get(g).push(actie);
  }
  $("#acties").replaceChildren(...[...groepen].flatMap(([naam, acties]) => [el("h3", {}, naam), ...rijen(acties)]), ...boekenBlok());
  renderSnelmenu(); // de boekenrij van het snelmenu volgt dezelfde lijst
}

// Onderaan de acties: de boeken die ik nu lees, compact (zelfde lijst als tabblad 📚).
// De link onder de boeken opent het tabblad 📚 (plakken, verversen, volgorde); die staat er ook zonder boeken.
function boekenBlok() {
  const boeken = gesorteerdeBoeken();
  return [
    el("h3", {}, "Boeken"),
    ...(boeken.length
      ? [el("div", { class: "leesgroep compact" }, ...boeken.map((i) =>
          el("button", { class: "actie", title: `Toevoegen aan ${i.naam}`, onclick: () => voegToeAan(i) },
            el("span", { class: "tekst" }, i.naam))))]
      : []),
    el("button", { class: "link boekenlink", onclick: () => wisselRechts("leeslijst") }, "📚 Lijst beheren"),
  ];
}

// Opeenvolgende acties met "alleenIcoon" komen samen in een raster met alleen de emoji:
// tot 6 knoppen op één rij, daarboven verdeeld over gelijke rijen (8 → 2 × 4).
// Opeenvolgende acties met "alleenTekst" (comedy) net zo, maar dan met alleen de naam (max. 4 per rij).
// Met "nieuweRij: true" begint een actie een eigen rij (bijv. 👊💪👍 onder de taken).
function kolommenVoor(aantal, max = 6) {
  return Math.ceil(aantal / Math.ceil(aantal / max));
}
const vormVan = (a) => (a.alleenIcoon ? "icoon" : a.alleenTekst ? "tekst" : "gewoon");
function rijen(acties) {
  const blokken = [];
  for (const a of acties) {
    const vorm = vormVan(a);
    const laatste = blokken.at(-1);
    if (laatste && laatste.vorm === vorm && !a.nieuweRij) laatste.acties.push(a);
    else blokken.push({ vorm, acties: [a] });
  }
  return blokken.map(({ vorm, acties }) =>
    el("div", vorm === "gewoon" ? { class: "groep" }
      : { class: vorm === "icoon" ? "groep iconen" : "groep teksten",
          style: `grid-template-columns: repeat(${kolommenVoor(acties.length, (vorm === "icoon" ? 6 : 4) - (krap() ? 2 : 0))}, 1fr)` },
      ...acties.map((a) =>
        el("button", { class: "actie", title: a.naam, "aria-label": a.naam, onclick: () => voerUit(a) },
          ...(vorm === "tekst" ? [el("span", { class: "tekst" }, a.naam)]
            : [el("span", { class: "ico" }, a.icoon || "•"), ...(vorm === "icoon" ? [] : [a.naam])])))));
}

// ── Snelmenu ───────────────────────────────────────────────────
// Balk onder de notitie met alleen de emoji van de acties die je zelf kiest (Instellingen), met vooraan altijd
// 🛒 (notitie op de boodschappenlijst).
// De keuze verwijst naar de naam van een actie; een naam die niet (meer) bestaat, wordt overgeslagen.
function snelkeuze() {
  const k = leesJSON(SLEUTEL.snelmenu, []);
  return Array.isArray(k) ? k.filter((n) => typeof n === "string") : [];
}
// Verticaal vegen (of scrollen) over de balk wisselt tussen de rijen: acties (emoji), comedy (🎭), boeken (📚)
// en de laatste podcasts (🎙️).
// Omhoog vegen (of omlaag scrollen) = de rij eronder, omlaag vegen = de rij erboven; na de laatste komt de eerste weer.
// Een rij zonder knoppen (geen comedy-acties, boeken of podcasts) wordt overgeslagen.
let snelModus = "acties";
const comedyActies = () => instellingen.acties.filter((a) => a.groep === "Comedy");
const snelModi = () => ["acties", ...(comedyActies().length ? ["comedy"] : []), ...(gesorteerdeBoeken().length ? ["boeken"] : []),
  ...(laatstePodcasts().length ? ["podcasts"] : [])];
function renderSnelmenu() {
  const gekozen = new Set(snelkeuze());
  const acties = instellingen.acties.filter((a) => gekozen.has(a.naam));
  if (!snelModi().includes(snelModus)) snelModus = "acties";
  // Geen focuswissel: de notitie (en het toetsenbord) blijft actief.
  const knop = (eigenschappen, ...inhoud) =>
    el("button", { type: "button", onmousedown: (e) => e.preventDefault(), ...eigenschappen }, ...inhoud);
  const kop = (emoji) => el("span", { class: "snelkop", "aria-hidden": "true" }, emoji);
  const woordknop = (a) => knop({ class: "actie woord", title: a.naam, onclick: () => voerUit(a) }, el("span", { class: "tekst" }, a.naam));
  // Boek of podcast: de notitie komt achteraan die notitie in de kluis.
  const toevoegknop = (soort) => (i) => knop({ class: `actie ${soort}`, title: `Toevoegen aan ${i.naam}`, onclick: () => voegToeAan(i) },
    el("span", { class: "tekst" }, i.naam));
  const inhoud = {
    acties: () => [
      knop({ class: "actie", title: "Op de boodschappenlijst", "aria-label": "Op de boodschappenlijst", onclick: naarBoodschappen },
        el("span", { class: "ico" }, "🛒")),
      ...acties.map((a) => a.alleenTekst ? woordknop(a)
        : knop({ class: "actie", title: a.naam, "aria-label": a.naam, onclick: () => voerUit(a) },
            el("span", { class: "ico" }, a.icoon || "•")))],
    comedy: () => [kop("🎭"), ...comedyActies().map(woordknop)],
    boeken: () => [kop("📚"), ...gesorteerdeBoeken().map(toevoegknop("boek"))],
    podcasts: () => [kop("🎙️"), ...laatstePodcasts().map(toevoegknop("boek podcast"))],
  };
  const balk = $("#snelmenu");
  balk.replaceChildren(...inhoud[snelModus]());
  balk.hidden = !acties.length;
  document.body.classList.toggle("met-snelmenu", acties.length > 0);
}
function wisselSnelmenu(stap = 1) {
  const modi = snelModi();
  if (modi.length < 2) return toast("Nog geen boeken: zie Acties › Boeken");
  snelModus = modi[(modi.indexOf(snelModus) + stap + modi.length) % modi.length];
  renderSnelmenu();
  $("#snelmenu").scrollLeft = 0;
}
{
  const balk = $("#snelmenu");
  // Aanraken: een duidelijk verticale veeg (omhoog = volgende rij, omlaag = vorige); horizontaal blijft gewoon schuiven.
  let start = null;
  balk.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  balk.addEventListener("touchend", (e) => {
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    start = null;
    if (Math.abs(dy) > 30 && Math.abs(dy) > 1.5 * Math.abs(dx)) wisselSnelmenu(dy < 0 ? 1 : -1);
  }, { passive: true });
  balk.addEventListener("touchcancel", () => { start = null; });
  // Trackpad of muiswiel: één wissel per scrollbeweging (naijlen telt niet als nieuwe beweging).
  let laatst = 0, som = 0, gewisseld = false;
  balk.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    const nu = Date.now();
    if (nu - laatst > 250) { som = 0; gewisseld = false; }
    laatst = nu;
    som += e.deltaY;
    if (!gewisseld && Math.abs(som) > 40) { gewisseld = true; wisselSnelmenu(som > 0 ? 1 : -1); }
  }, { passive: false });
}

function wisselPaneel(paneel) {
  const klasse = paneel + "-open";
  const open = !document.body.classList.contains(klasse);
  if (smal()) sluitPanelen();
  document.body.classList.toggle(klasse, open);
  if (!smal()) {
    schrijf(SLEUTEL.weergave, {
      lijst: document.body.classList.contains("lijst-open"),
      acties: document.body.classList.contains("acties-open"),
    });
  }
  if (open && paneel === "lijst") renderLijst();
}
function sluitPanelen() {
  document.body.classList.remove("lijst-open", "acties-open");
}
function pasWeergaveToe() {
  if (smal()) return sluitPanelen();
  const w = leesJSON(SLEUTEL.weergave, { lijst: true, acties: true });
  document.body.classList.toggle("lijst-open", !!w.lijst);
  document.body.classList.toggle("acties-open", !!w.acties);
  ververs();
}

let toastTimer = null;
function toast(tekst, knop = "", bijKlik = null, duur = knop ? 7000 : 3000) {
  const t = $("#toast");
  t.querySelector("span").textContent = tekst;
  const b = t.querySelector("button");
  b.textContent = knop;
  b.onclick = () => { t.hidden = true; bijKlik?.(); };
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, duur);
}

// ── Instellingen ───────────────────────────────────────────────
const dlg = $("#dlgInstellingen");
const frm = $("#frmInstellingen");

function vulInstellingen(acties = instellingen.acties, gekozen = snelkeuze()) {
  frm.kluis.value = instellingen.kluis;
  frm.nieuwNaMinuten.value = instellingen.nieuwNaMinuten;
  frm.acties.value = JSON.stringify(acties, null, 2);
  vulSnelmenuKeuze(acties, gekozen);
  $("#fout").textContent = "";
  meldKopie("");
}

// Per groep een rij aan/uit-knoppen (emoji + naam) voor het snelmenu.
function vulSnelmenuKeuze(acties, gekozen) {
  const aan = new Set(gekozen);
  const groepen = new Map();
  for (const a of acties) {
    if (!a || !a.naam) continue;
    const g = a.groep || "Acties";
    if (!groepen.has(g)) groepen.set(g, []);
    groepen.get(g).push(a);
  }
  $("#snelmenuOpties").replaceChildren(...[...groepen].flatMap(([g, lijst]) => [
    el("h3", {}, g),
    el("div", { class: "chips" }, ...lijst.map((a) =>
      el("label", { class: "chip", title: a.naam },
        el("input", { type: "checkbox", value: a.naam, ...(aan.has(a.naam) ? { checked: "" } : {}) }),
        el("span", { class: "ico" }, a.icoon || "•"), a.naam))),
  ]));
}
const snelVinkjes = () => [...document.querySelectorAll("#snelmenuOpties input[type=checkbox]")];
const gekozenInDialoog = () => [...new Set(snelVinkjes().filter((i) => i.checked).map((i) => i.value))];

function controleerActies(acties) {
  if (!Array.isArray(acties)) throw new Error("De acties moeten een lijst zijn: [ … ]");
  acties.forEach((a, i) => {
    if (!a || typeof a !== "object" || !a.naam) throw new Error(`Actie ${i + 1} mist een "naam"`);
    maakOpdracht(a, "Test\nregel");
  });
}

$("#btnInstellingen").addEventListener("click", () => { vulInstellingen(); dlg.showModal(); });
$("#btnSnelmenu").addEventListener("click", () => {
  vulInstellingen();
  dlg.showModal();
  snelVinkjes()[0]?.focus({ preventScroll: true }); // niet het kluisveld, dan springt het toetsenbord op
  $("#snelmenuKeuze").scrollIntoView({ block: "start" });
});
$("#btnStandaard").addEventListener("click", () => vulInstellingen(STANDAARD_ACTIES, gekozenInDialoog()));
$("#btnSnelAlles").addEventListener("click", () => snelVinkjes().forEach((i) => { i.checked = true; }));
$("#btnSnelNiets").addEventListener("click", () => snelVinkjes().forEach((i) => { i.checked = false; }));
// Zijn de acties in het JSON-veld aangepast, dan de keuzelijst daarop bijwerken.
frm.acties.addEventListener("change", () => {
  try {
    const acties = JSON.parse(frm.acties.value);
    if (Array.isArray(acties)) vulSnelmenuKeuze(acties, gekozenInDialoog());
  } catch {
    /* ongeldige JSON: melding volgt bij Opslaan */
  }
});
frm.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "opslaan") return;
  try {
    const acties = JSON.parse(frm.acties.value);
    const vorige = instellingen;
    instellingen = { kluis: frm.kluis.value.trim(), nieuwNaMinuten: Number(frm.nieuwNaMinuten.value) || 0, acties };
    try {
      controleerActies(acties);
    } catch (fout) {
      instellingen = vorige;
      throw fout;
    }
    // Alleen aangepaste acties bewaren; zo komen nieuwe standaardacties na een update vanzelf mee.
    const bewaren = { kluis: instellingen.kluis, nieuwNaMinuten: instellingen.nieuwNaMinuten };
    if (JSON.stringify(acties) !== JSON.stringify(STANDAARD_ACTIES)) bewaren.acties = acties;
    schrijf(SLEUTEL.instellingen, bewaren);
    schrijf(SLEUTEL.snelmenu, gekozenInDialoog());
    renderActies();
    toast("Instellingen bewaard");
  } catch (fout) {
    e.preventDefault();
    $("#fout").textContent = fout.message;
  }
});

// ── Reservekopie ───────────────────────────────────────────────
// Eén JSON-bestand met alle "klad.*"-sleutels, letterlijk zoals ze in localStorage staan (dus ook die van
// boodschappen.js en van latere uitbreidingen). Nodig bij een nieuw icoon op het beginscherm: iOS geeft
// elk icoon een eigen, lege opslag.
const VOORVOEGSEL = "klad.";
const eigenSleutels = () => Object.keys(localStorage).filter((k) => k.startsWith(VOORVOEGSEL));
const telNotities = (lijst) => {
  const n = lijst.filter((x) => !x.verwijderd && !isLeeg(x)).length;
  return n === 1 ? "1 notitie" : `${n} notities`;
};
// Een melding (toast) valt achter het venster Instellingen; daarom staat hij onder de knoppen.
function meldKopie(tekst, fout = false) {
  $("#kopieMelding").textContent = tekst;
  $("#kopieMelding").classList.toggle("fout", fout);
}

async function exporteer() {
  bewaar();
  const opslag = Object.fromEntries(eigenSleutels().map((k) => [k, localStorage.getItem(k)]));
  const nu = new Date();
  const naam = `aantekeningen-${stempel(nu).slice(0, 10)}-${twee(nu.getHours())}${twee(nu.getMinutes())}.json`;
  const inhoud = JSON.stringify({ aantekeningen: "reservekopie", versie: 1, gemaakt: nu.toISOString(), opslag });
  const klaar = `Reservekopie gemaakt: ${telNotities(notities)}.`;
  const afgebroken = "Exporteren afgebroken; er is geen reservekopie bewaard.";
  if (echteApp) {
    try {
      return meldKopie(await echteApp.roep("bewaarBestand", { naam, inhoud }) ? klaar : afgebroken);
    } catch (fout) {
      return meldKopie(`Exporteren lukt niet: ${fout.message}`, true);
    }
  }
  const bestand = new File([inhoud], naam, { type: "application/json" });
  // iPhone en iPad: deelmenu ("Bewaar in Bestanden"). Op de Mac heeft dat menu geen bewaarknop: daar downloaden.
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [bestand] })) {
    try {
      await navigator.share({ files: [bestand] });
      return meldKopie(klaar);
    } catch (fout) {
      if (fout.name === "AbortError") return meldKopie(afgebroken);
    }
  }
  const a = el("a", { href: URL.createObjectURL(bestand), download: naam });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  meldKopie(klaar);
}

// Geeft { opslag, notities } of een fout met een leesbare melding. Er is dan nog niets veranderd.
function leesReservekopie(tekst) {
  let data;
  try { data = JSON.parse(tekst); } catch { throw new Error("Dit is geen reservekopie van Aantekeningen."); }
  if (data?.aantekeningen !== "reservekopie") throw new Error("Dit is geen reservekopie van Aantekeningen.");
  if (data.versie !== 1) throw new Error("Deze reservekopie komt uit een nieuwere versie. Werk de app eerst bij.");
  const kapot = new Error("De reservekopie is beschadigd; er is niets veranderd.");
  const paren = data.opslag && typeof data.opslag === "object" ? Object.entries(data.opslag) : [];
  if (!paren.length || paren.some(([k, w]) => !k.startsWith(VOORVOEGSEL) || typeof w !== "string")) throw kapot;
  let lijst;
  try {
    for (const [k, w] of paren) if (k !== SLEUTEL.thema) JSON.parse(w);
    lijst = JSON.parse(data.opslag[SLEUTEL.notities]);
  } catch { throw kapot; }
  if (!Array.isArray(lijst) || lijst.some((n) => typeof n?.id !== "string" || typeof n.tekst !== "string")) throw kapot;
  return { opslag: data.opslag, notities: lijst, gemaakt: new Date(data.gemaakt) };
}

function zetTerug(opslag) {
  const vorige = Object.fromEntries(eigenSleutels().map((k) => [k, localStorage.getItem(k)]));
  const vervang = (nieuw) => {
    eigenSleutels().forEach((k) => localStorage.removeItem(k));
    Object.entries(nieuw).forEach(([k, w]) => localStorage.setItem(k, w));
  };
  try {
    vervang(opslag);
  } catch (fout) { // bijvoorbeeld te weinig ruimte
    vervang(vorige);
    throw new Error(`Terugzetten lukt niet; er is niets veranderd. (${fout.message})`);
  }
}

async function importeer(bestand) {
  try {
    const kopie = leesReservekopie(await bestand.text());
    bewaar();
    const van = isNaN(kopie.gemaakt) ? "" : ` van ${stempel(kopie.gemaakt).slice(0, 17)}`;
    if (!confirm(`Reservekopie${van} terugzetten (${telNotities(kopie.notities)})?\n\nAlles wat nu in deze app staat (${telNotities(notities)}) wordt vervangen. Dit kan niet ongedaan worden gemaakt.`)) return;
    sluitBoodschappen(); // anders bewaart die bij het herladen zijn oude lijst
    zetTerug(kopie.opslag);
    teruggezet = true;
    sessionStorage.setItem("teruggezet", "ja"); // melding na het herladen (zie Start)
    location.reload();
  } catch (fout) {
    meldKopie(fout.message, true);
  }
}
$("#btnExporteer").addEventListener("click", exporteer);
$("#btnImporteer").addEventListener("click", () => { meldKopie(""); $("#importBestand").click(); });
$("#importBestand").addEventListener("change", (e) => {
  const bestand = e.target.files?.[0];
  e.target.value = ""; // zo werkt hetzelfde bestand een tweede keer ook
  if (bestand) importeer(bestand);
});

// ── Kluismap (alleen in de echte app) ──────────────────────────
// Eén keer de map van de kluis kiezen; daarna schrijft de app daar rechtstreeks in, zonder Obsidian te openen.
function toonKluismap(tekst, fout = false) {
  $("#kluisStatus").textContent = tekst ?? (echteApp.kluis ? `Gekozen: ${echteApp.kluis}` : "Nog geen map gekozen: elke actie opent Obsidian.");
  $("#kluisStatus").classList.toggle("fout", fout);
}
if (echteApp) {
  $("#kluismap").hidden = false;
  toonKluismap();
  $("#btnKluismap").addEventListener("click", async () => {
    try {
      echteApp.kluis = (await echteApp.roep("kiesKluis")) ?? echteApp.kluis; // null = geannuleerd
      toonKluismap();
    } catch (fout) {
      toonKluismap(fout.message, true);
    }
  });
}

// ── Opsommingen ────────────────────────────────────────────────
// Na Enter op een regel met "- ", "* ", "+ ", "• ", "1. " of "1) " (ook met "[ ] ") komt hetzelfde
// teken of het volgende nummer op de nieuwe regel. Enter op een leeg item haalt het teken weg.
// Dit is de Enter-toets van CodeMirror (zie extensies); op iOS komt die ná de gewone Enter, zodat autocorrectie werkt.
// Eén wijziging = één stap voor ongedaan maken (⌘Z). De selectie daarna telt in de nieuwe tekst.
function zetTekstIn(van, tot, tekst, selVan = van + tekst.length, selTot = selVan) {
  view.dispatch({
    changes: { from: van, to: tot, insert: tekst },
    selection: { anchor: selVan, head: selTot },
    scrollIntoView: true,
    userEvent: "input",
  });
}
// Arceren (⌘H of ⌘⇧H, teken "==") en vet (⌘B, teken "**"): het teken om de selectie, of weghalen als het er al
// omheen staat. Zonder selectie: ==|== of **|**. Over meerdere regels: per regel, na een eventueel kopje-,
// opsommings- of nummerteken (anders is het geen lijst meer).
const REGELBEGIN = /^(\s*(?:#{1,6}\s+|(?:[-*+•]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?)(.*?)(\s*)$/;
function wisselOpmaak(teken) {
  const n = teken.length;
  const t = tekstVanEditor();
  let { from: a, to: b } = view.state.selection.main;
  while (a < b && /\s/.test(t[a])) a++; // spatie of regeleinde aan de rand van de selectie niet meenemen
  while (b > a && /\s/.test(t[b - 1])) b--;
  const sel = t.slice(a, b);
  if (sel.includes("\n")) {
    const regels = sel.split("\n").map((r) => REGELBEGIN.exec(r));
    const gevuld = regels.filter((m) => m[2]);
    const weg = gevuld.length > 0 && gevuld.every((m) => m[2].length >= 2 * n && m[2].startsWith(teken) && m[2].endsWith(teken));
    const nieuw = regels.map(([, begin, kern, eind]) =>
      !kern ? begin + eind : begin + (weg ? kern.slice(n, -n) : teken + kern + teken) + eind).join("\n");
    zetTekstIn(a, b, nieuw, a, a + nieuw.length);
  } else if (a >= n && t.slice(a - n, a) === teken && t.slice(b, b + n) === teken) {
    zetTekstIn(a - n, b + n, sel, a - n, b - n);
  } else if (sel.length >= 2 * n && sel.startsWith(teken) && sel.endsWith(teken)) {
    zetTekstIn(a, b, sel.slice(n, -n), a, b - 2 * n);
  } else {
    zetTekstIn(a, b, teken + sel + teken, a + n, b + n);
  }
}
// Geeft true als de Enter hiermee is afgehandeld; anders volgt een gewone nieuwe regel.
// Staat er een genummerde lijst onder, dan schuiven die nummers in dezelfde stap mee (lijsten.js).
function vervolgLijst(v) {
  const { doc, selection } = v.state;
  const sel = selection.main;
  if (!sel.empty || selection.ranges.length > 1) return false;
  const regel = doc.lineAt(sel.head);
  const volgende = regel.number < doc.lines ? doc.sliceString(regel.to + 1).split("\n") : [];
  const lijst = enterInLijst(doc.sliceString(regel.from, sel.head), doc.sliceString(sel.head, regel.to), volgende);
  if (!lijst) return false;
  const van = lijst.leeg ? regel.from : sel.head;
  v.dispatch({
    changes: [
      { from: van, to: sel.head, insert: lijst.erbij },
      ...lijst.nummers.map((n) => {
        const begin = doc.line(regel.number + 1 + n.regel).from;
        return { from: begin + n.van, to: begin + n.tot, insert: n.tekst };
      }),
    ],
    selection: { anchor: van + lijst.erbij.length },
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}
// Op iPhone/iPad wacht CodeMirror hooguit 50 ms op de Enter van iOS zelf en voert dan de Enter-toets hierboven uit. Is iOS
// trager (autocorrectie, drukke telefoon), dan komt zijn regeleinde er daarna nog bij: een leeg opsommingsteken met de
// cursor een regel te laag. Dat tweede regeleinde van dezelfde Enter telt niet; een echte volgende Enter komt altijd
// eerst als toets binnen en niet hier.
let laatsteEnter = { doc: null, t: 0 };
function enter(v, gedaan) {
  laatsteEnter = { doc: v.state.doc, t: Date.now() };
  return gedaan;
}
const dubbeleEnter = (v, tekst) =>
  tekst.includes("\n") && !tekst.trim() && v.state.doc === laatsteEnter.doc && Date.now() - laatsteEnter.t < 1000;

// ── Gebeurtenissen ─────────────────────────────────────────────
$("#btnLijst").addEventListener("click", () => wisselPaneel("lijst"));
$("#btnActies").addEventListener("click", () => wisselRechts("acties"));
$("#btnVerversLeeslijst").addEventListener("click", () =>
  openUri(`obsidian://adv-uri?vault=${encodeURIComponent(instellingen.kluis)}&filepath=${encodeURIComponent(LEESLIJST_NOTITIE)}`));
$("#btnPlakLeeslijst").addEventListener("click", plakLeeslijst);
$("#btnNieuw").addEventListener("click", nieuweNotitie);
// Plakken: klembordtekst op de cursorplek, of op een nieuwe regel achteraan.
$("#btnPlak").addEventListener("click", async () => {
  let tekst = "";
  try {
    tekst = await navigator.clipboard.readText();
  } catch {
    return toast("Geen toegang tot het klembord");
  }
  if (!tekst) return toast("Het klembord is leeg");
  const huidigeTekst = tekstVanEditor();
  const { from, to } = view.state.selection.main;
  const achteraan = from === huidigeTekst.length && huidigeTekst && !huidigeTekst.endsWith("\n");
  zetTekstIn(from, to, (achteraan ? "\n" : "") + tekst.replace(/\r\n?/g, "\n"));
  view.focus();
});
// Licht/donker: 🌙 = nu licht (tik voor donker), ☀️ = nu donker. Zonder eigen keuze volgt de app het systeem.
const systeemDonker = matchMedia("(prefers-color-scheme: dark)");
const huidigThema = () => localStorage.getItem(SLEUTEL.thema) || (systeemDonker.matches ? "donker" : "licht");
function toonThema() {
  const donker = huidigThema() === "donker";
  document.documentElement.dataset.thema = donker ? "donker" : "licht";
  $("#btnThema").textContent = donker ? "☀️" : "🌙";
  $('meta[name="theme-color"]').content = donker ? "#1f1f1f" : "#fbfaf8";
}
$("#btnThema").addEventListener("click", () => {
  localStorage.setItem(SLEUTEL.thema, huidigThema() === "donker" ? "licht" : "donker");
  toonThema();
});
systeemDonker.addEventListener("change", toonThema);
toonThema();
$("#btnWeg").addEventListener("click", () => {
  const n = huidige();
  if (isLeeg(n)) return toast("De notitie is al leeg");
  naarPrullenmand(n.id);
});
document.querySelectorAll("[data-sluit]").forEach((e) => e.addEventListener("click", sluitPanelen));
document.querySelectorAll("#paneelLijst .segment button").forEach((b) =>
  b.addEventListener("click", () => {
    tab = b.dataset.tab;
    document.querySelectorAll("#paneelLijst .segment button").forEach((x) => x.classList.toggle("actief", x === b));
    renderLijst();
  })
);
$("#zoek").addEventListener("input", (e) => { zoekterm = e.target.value.trim(); renderLijst(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && smal()) sluitPanelen();
  // In de notitie: ⌘H of ⌘⇧H = arceren, ⌘B = vet. Zonder preventDefault gaat ⌘⇧H naar de startpagina.
  // (⌘H verbergt op de Mac de app, tenzij "Verberg …" in Systeeminstellingen een andere toets heeft.)
  if (e.metaKey && !e.ctrlKey && !e.altKey && view.hasFocus && !dlg.open) {
    const toets = (e.key || "").toLowerCase();
    const teken = toets === "h" || e.code === "KeyH" ? "=="
      : !e.shiftKey && (toets === "b" || e.code === "KeyB") ? "**" : "";
    if (teken) {
      e.preventDefault();
      if (!e.repeat) wisselOpmaak(teken);
      return;
    }
  }
  // ⌘[ = linkerpaneel (inbox en prullenmand), ⌘] = actiepaneel; nog een keer = weg.
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || dlg.open) return;
  const links = e.key === "[" || e.code === "BracketLeft";
  const rechts = e.key === "]" || e.code === "BracketRight";
  if (!links && !rechts) return;
  e.preventDefault(); // anders gaat de browser terug of vooruit
  if (e.repeat) return;
  if (links) wisselPaneel("lijst");
  else wisselRechts("acties");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    verborgenSinds = Date.now();
    bewaar();
  } else {
    opruimen();
    nieuwNaPauze(verborgenSinds);
    toonHuidige();
    cursorInNotitie();
    if (echteApp) haalPostOp();
  }
});
if (echteApp) window.addEventListener("post", haalPostOp);
window.addEventListener("pagehide", bewaar);
// Terug naar het venster (bijv. ⌘Tab op de Mac): cursor weer in de notitie.
window.addEventListener("focus", () => cursorInNotitie());
// Een tweede venster (bijv. op de Mac) houdt zo dezelfde stand bij.
window.addEventListener("storage", (e) => {
  if (e.key === SLEUTEL.thema) toonThema();
  if (e.key === SLEUTEL.notities) {
    notities = leesJSON(SLEUTEL.notities, []);
    if (!view.hasFocus) toonHuidige();
    else ververs();
  }
  if (e.key === SLEUTEL.instellingen) {
    instellingen = { ...STANDAARD_INSTELLINGEN, ...leesJSON(SLEUTEL.instellingen, {}) };
    renderActies();
  }
  if (e.key === SLEUTEL.snelmenu) renderSnelmenu();
  if (e.key === SLEUTEL.leeslijst || e.key === SLEUTEL.boekvolgorde) {
    renderActies();
    if (paneelModus === "leeslijst") renderLeeslijst();
  }
});
smalMedia.addEventListener("change", () => { pasWeergaveToe(); renderActies(); });
krapMedia.addEventListener("change", renderActies);
// Met de panelen ernaast typ je na een knop meteen verder: de cursor (en op de iPad het toetsenbord) blijft in de notitie.
document.querySelectorAll(".paneel").forEach((p) => p.addEventListener("mousedown", (e) => {
  if (!smal() && e.target.closest("button")) e.preventDefault();
}));

// Op iOS krimpt het scherm niet mee met het toetsenbord; zo blijft de cursor in beeld
// en staat het snelmenu net boven het toetsenbord.
if (window.visualViewport) {
  const root = document.documentElement;
  const pas = () => {
    root.style.setProperty("--hoogte", visualViewport.height + "px");
    // Toetsenbord open: de marge voor de thuisbalk (safe-area onderin) is dan niet nodig.
    const vol = Math.max(window.innerHeight, root.clientHeight);
    root.classList.toggle("toetsenbord", vol - visualViewport.height > 120);
    if (visualViewport.scale < 1.05) window.scrollTo(0, 0); // niet bij inzoomen
  };
  visualViewport.addEventListener("resize", pas);
  visualViewport.addEventListener("scroll", pas); // iOS schuift de pagina soms op bij het openen van het toetsenbord
  pas();
}

// Cursor meteen in de notitie, bij het openen en bij terugkomen in de app. Niet als je in een
// ander veld zit, Instellingen open is, de boodschappenlijst open is of een paneel over de notitie ligt.
// Op iPhone en iPad laat iOS het toetsenbord zonder tik niet verschijnen.
function cursorInNotitie({ naarEinde = false } = {}) {
  if (dlg.open || document.hidden || boodschappenOpen()) return;
  if (smal() && document.body.matches(".lijst-open, .acties-open")) return;
  const actief = document.activeElement;
  if (actief && !view.hasFocus && actief.matches("input, textarea, select")) return;
  view.focus();
  if (naarEinde) {
    const eind = view.state.doc.length;
    view.dispatch({ selection: { anchor: eind }, effects: EditorView.scrollIntoView(eind, { y: "end" }) });
  }
}

// ── Start ──────────────────────────────────────────────────────
const hersteld = herstelOnderweg();
opruimen();
nieuwNaPauze(null);
toonHuidige();
bewaar();
renderActies();
pasWeergaveToe();
startBoodschappen({
  toast: (tekst, knop, bijKlik) => toast(tekst, knop, bijKlik, knop ? 4000 : 2000), // korter dan elders
  bijOpenen: () => { if (smal()) sluitPanelen(); },
  bijSluiten: () => cursorInNotitie(),
});
cursorInNotitie({ naarEinde: true });
if (sessionStorage.getItem("teruggezet")) {
  sessionStorage.removeItem("teruggezet");
  toast(`Reservekopie teruggezet: ${telNotities(notities)}`);
}
if (hersteld) toast(`${hersteld === 1 ? "1 notitie was" : `${hersteld} notities waren`} nog niet zeker doorgezet en ${hersteld === 1 ? "staat" : "staan"} weer in de inbox`, "", null, 7000);
if (echteApp) haalPostOp();
navigator.storage?.persist?.().catch(() => {});
if ("serviceWorker" in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
  // Is er een nieuwe versie geïnstalleerd, dan één keer herladen zodat je die meteen ziet.
  const hadVersie = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadVersie) { bewaar(); location.reload(); }
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
