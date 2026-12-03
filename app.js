"use strict";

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
const STANDAARD_ACTIES = [
  { groep: "Dagnotitie", naam: "Dankbaar", icoon: "❤️", alleenIcoon: true, soort: "dagnotitie", kop: "Vandaag ben ik dankbaar voor" },
  { groep: "Dagnotitie", naam: "Reflectie", icoon: "🟠", alleenIcoon: true, soort: "dagnotitie", kop: "Reflecties" },
  { groep: "Dagnotitie", naam: "Aantekening", icoon: "⛔️", alleenIcoon: true, soort: "dagnotitie", kop: "LOG" },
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
  { groep: "Kennis", naam: "Boek", icoon: "📗", alleenIcoon: true, soort: "template", template: TEMPLATES + "📗 Boek.md" },
  { groep: "Kennis", naam: "Film/serie", icoon: "🎬", alleenIcoon: true, soort: "template", template: TEMPLATES + "🎬 Film, serie, docu of show.md" },
  { groep: "Kennis", naam: "Podcast", icoon: "🎙️", alleenIcoon: true, soort: "template", template: TEMPLATES + "🎙️ Podcast.md" },
  { groep: "Kennis", naam: "Locatie", icoon: "📍", alleenIcoon: true, soort: "template", template: TEMPLATES + "📍 Locatie.md", extra: { snel: "ja" } },
  { groep: "Ideeën", naam: "Grap", icoon: "🎭", alleenIcoon: true, soort: "template", template: TEMPLATES + "🎭 Grap en comedy.md" },
  { groep: "Ideeën", naam: "Goed idee", icoon: "💡", alleenIcoon: true, soort: "notitie", map: "1. Persoonlijk/6.💡ideeën", link: "⭕️ Bron - goedidee" },
  { groep: "Ideeën", naam: "Blogidee", icoon: "📄", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Bron - blogidee" },
  { groep: "Ideeën", naam: "6 word story", icoon: "6️⃣", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Sixword" },
  { groep: "Ideeën", naam: "Inbox (+)", icoon: "📥", alleenIcoon: true, soort: "notitie", map: "+" },
  { groep: "Ideeën", naam: "Uitspraak", icoon: "📣", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Bron - uitspraak" },
  { groep: "Ideeën", naam: "Verlanglijst", icoon: "🎁", alleenIcoon: true, soort: "notitie", map: REFERENTIES, link: "⭕️ Verlanglijst" },
  { groep: "Ideeën", naam: "Droom", icoon: "💭", alleenIcoon: true, soort: "template", template: TEMPLATES + "💭 Droom.md", extra: { snel: "ja" } },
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

function bewaar() {
  clearTimeout(bewaarTimer);
  bewaarTimer = null;
  schrijf(SLEUTEL.notities, notities);
  schrijf(SLEUTEL.huidig, JSON.stringify(huidigId));
}
function bewaarStraks() {
  clearTimeout(bewaarTimer);
  bewaarTimer = setTimeout(() => { bewaar(); ververs(); }, 400);
}

// ── Notities ───────────────────────────────────────────────────
const $ = (s) => document.querySelector(s);
const editor = $("#editor");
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

function toonHuidige() {
  const n = huidige();
  if (editor.value !== n.tekst) {
    editor.value = n.tekst;
    editor.scrollTop = 0;
  }
  toonOpmaak();
  telTekst();
  ververs();
}

// ── Opmaak: Markdown-kleuren zoals in Obsidian ─────────────────
// Het invoerveld blijft een gewone textarea (ongedaan maken, autocorrectie en lijsten blijven werken).
// De tekst daarin is doorzichtig; #opmaak eronder toont dezelfde tekst met kleuren voor # / ## / ###,
// **vet**, ==arceren== en links ([[wiki]], [tekst](url), https://…). Tekens als ** blijven zichtbaar, gedimd.
const opmaak = $("#opmaak");
// Safari op iPhone/iPad zet de tekst in een textarea een paar pixels naar binnen (links en rechts), andere
// browsers niet. Niet gokken maar meten: twee onzichtbare proefvelden van 10 en 20 kolommen; het verschil is
// 10 tekens, wat overblijft is de binnenruimte. De opmaaklaag krijgt dezelfde ruimte (--binnenruimte).
function meetBinnenruimte() {
  const proef = el("div", { class: "proef", "aria-hidden": "true" },
    el("textarea", { cols: "10", tabindex: "-1" }), el("textarea", { cols: "20", tabindex: "-1" }));
  document.body.append(proef);
  const [smal, breed] = [...proef.children].map((t) => t.getBoundingClientRect().width);
  proef.remove();
  const binnen = Math.floor((2 * smal - breed) / 2); // per kant; afronding van de kolommen geeft hooguit +½
  return binnen >= 1 && binnen <= 4 ? binnen : 0;
}
const binnenruimte = meetBinnenruimte();
document.documentElement.style.setProperty("--binnenruimte", `${binnenruimte}px`);
const ontsnap = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const teken = (t) => `<span class="md-teken">${ontsnap(t)}</span>`;
const INLINE = /\[\[([^\]\n]+)\]\]|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()\]]+)|(\*\*|__)(?=\S)(.*?\S)\5|==(?=\S)(.*?\S)==/g;
function inline(t) {
  let uit = "";
  let vanaf = 0;
  for (const m of t.matchAll(INLINE)) {
    const [heel, wiki, tekst, url, kaal, vet, vetIn, mark] = m;
    uit += ontsnap(t.slice(vanaf, m.index));
    if (wiki !== undefined) uit += teken("[[") + `<span class="md-link">${ontsnap(wiki)}</span>` + teken("]]");
    else if (tekst !== undefined) uit += teken("[") + `<span class="md-link">${inline(tekst)}</span>` + teken(`](${url})`);
    else if (kaal !== undefined) uit += `<span class="md-link">${ontsnap(kaal)}</span>`;
    else if (vet !== undefined) uit += teken(vet) + `<span class="md-vet">${inline(vetIn)}</span>` + teken(vet);
    else uit += teken("==") + `<span class="md-mark">${inline(mark)}</span>` + teken("==");
    vanaf = m.index + heel.length;
  }
  return uit + ontsnap(t.slice(vanaf));
}
function opmaakHtml(tekst) {
  const html = tekst.split("\n").map((regel) => {
    const kop = /^(#{1,3})([ \t].*)$/.exec(regel); // "# Titel"; "#tag" en "####" niet
    return kop ? `<span class="md-h${kop[1].length}">${teken(kop[1])}${inline(kop[2])}</span>` : inline(regel);
  }).join("\n");
  return tekst.endsWith("\n") ? html + " " : html; // anders telt de lege laatste regel niet mee
}
function toonOpmaak() {
  opmaak.firstElementChild.innerHTML = opmaakHtml(editor.value);
  volgEditor();
}
// Even breed als het tekstdeel van de textarea (zonder een eventuele schuifbalk) en even ver gescrold.
function volgEditor() {
  opmaak.style.width = `${editor.clientWidth}px`;
  opmaak.scrollTop = editor.scrollTop;
}
editor.addEventListener("scroll", () => { opmaak.scrollTop = editor.scrollTop; });
new ResizeObserver(volgEditor).observe(editor);

// Teller in de balk: "9c" met "1w" eronder (white-space: pre). Tekens = alles (ook spaties en regeleinden);
// woorden = stukken zonder spaties met minstens één letter of cijfer (een los "-" telt niet).
function telTekst() {
  const tekst = editor.value;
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
  const h = vind(huidigId);
  if (!(h && !h.verwijderd && isLeeg(h))) maakNieuw();
  wissel(huidigId);
  editor.focus();
}

function openNotitie(id) {
  const n = vind(id);
  if (!n || n.verwijderd) return;
  wissel(id);
  if (smal()) sluitPanelen();
  editor.focus();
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
const enc = encodeURIComponent;
const twee = (g) => String(g).padStart(2, "0");
const tijd = (d) => `${twee(d.getHours())}:${twee(d.getMinutes())}`;
const stempel = (d) => `${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}, ${tijd(d)}:${twee(d.getSeconds())}`;
// Bestandsnaam = eerste regel zonder tekens die Obsidian of iOS niet toestaan, maximaal 200 bytes.
function schoneNaam(s) {
  let naam = s.replace(/^#+\s*/, "").replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim();
  const bytes = new TextEncoder();
  while (bytes.encode(naam).length > 200) naam = [...naam].slice(0, -1).join("").trim();
  return naam;
}

// Opsommingsteken aan het begin van een regel weg; dagnotitie en boeken zetten er zelf "- " voor.
const zonderTeken = (regel) => regel.trim().replace(/^[-*+•](\s+|$)/, "").trim();

function bouwUri(actie, tekst) {
  const basis = `obsidian://adv-uri?vault=${enc(instellingen.kluis)}`;
  const nu = new Date();
  switch (actie.soort) {
    case "template": {
      if (!actie.template) throw new Error(`"${actie.naam}" mist "template"`);
      // De tekst gaat dubbel gecodeerd mee: Obsidian decodeert één keer, het template de tweede keer.
      // Zo komen tekens als % en & altijd heel aan.
      let uri = `${basis}&commandid=${enc("templater-obsidian:create-" + actie.template)}&text=${enc(enc(tekst))}`;
      // "bron" vult in de taaktemplates het veld "brontaak"; "snel=ja" slaat daar de vragen over project, tijd en motivatie over.
      for (const [k, v] of Object.entries({ bron: "aantekeningenapp", ...actie.extra })) uri += `&${enc(k)}=${enc(v)}`;
      return uri;
    }
    case "dagnotitie": {
      if (!actie.kop) throw new Error(`"${actie.naam}" mist "kop"`);
      const regels = tekst.split("\n").map(zonderTeken).filter(Boolean).map((r) => `- ${tijd(nu)}: ${r}`).join("\n");
      return `${basis}&daily=true&heading=${enc(actie.kop)}&mode=append&data=${enc(regels)}`;
    }
    case "notitie": {
      const [eerste, ...rest] = tekst.split("\n");
      const naam = schoneNaam(eerste) || `Aantekening ${stempel(nu).replace(/[,:]/g, "")}`;
      const map = (actie.map || "").replace(/^\/+|\/+$/g, "");
      const pad = `${map ? map + "/" : ""}${actie.voorvoegsel || ""}${naam}.md`;
      const links = [].concat(actie.link || []).map((l) => `[[${l}]]`).join(" ");
      const delen = [
        `---\naangemaakt: ${stempel(nu)}\naangepast: ${stempel(nu)}\nstatus: aangemaakt\n---\n# ${eerste.trim()}`,
        rest.join("\n").trim(),
        links,
      ];
      const inhoud = delen.filter(Boolean).join("\n\n") + "\n";
      return `${basis}&filepath=${enc(pad)}&data=${enc(inhoud)}&mode=new`;
    }
    default:
      throw new Error(`onbekende soort "${actie.soort}" bij "${actie.naam}"`);
  }
}

function openUri(uri) {
  window.location.href = uri;
}

function voerUit(actie) {
  const n = huidige();
  const tekst = n.tekst.trim();
  if (!tekst) return toast("De notitie is leeg");
  let uri;
  try {
    uri = bouwUri(actie, tekst);
  } catch (e) {
    return toast("Actie klopt niet: " + e.message);
  }
  verstuur(n, uri, `${actie.icoon || ""} ${actie.naam} → Obsidian`.trim());
}

// Doorgezet = naar de prullenmand; daar ligt de notitie nog 30 dagen als vangnet.
function verstuur(n, uri, melding) {
  const id = n.id;
  n.verwijderd = Date.now();
  maakNieuw();
  wissel(huidigId);
  if (smal()) sluitPanelen();
  openUri(uri);
  toast(melding, "Ongedaan maken", () => terugzetten(id));
}

// ── Boeken ─────────────────────────────────────────────────────
// De lijst komt uit Obsidian via het klembord (zie LEESLIJST_NOTITIE).
// Kiezen = de notitie als opsomming achteraan de boeknotitie zetten.
function voegToeAan(item) {
  const n = huidige();
  const tekst = n.tekst.trim();
  if (!tekst) return toast("De notitie is leeg");
  const regels = tekst.split("\n").map(zonderTeken).filter(Boolean).map((r) => "- " + r).join("\n");
  const uri = `obsidian://adv-uri?vault=${enc(instellingen.kluis)}&filepath=${enc(item.pad)}&mode=append&data=${enc(regels)}`;
  verstuur(n, uri, `Toegevoegd aan ${item.naam}`);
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
  const sorteren = boekenSorteren && boeken.length > 1;
  const kop = el("div", { class: "kopregel" }, el("h3", {}, "Boeken die ik nu lees"),
    ...(boeken.length > 1
      ? [el("button", { class: "link", onclick: () => { boekenSorteren = !sorteren; renderLeeslijst(); } }, sorteren ? "Klaar" : "Volgorde")]
      : []));
  const pijl = (i, n, stap) =>
    el("button", {
      class: "knop", "data-pad": i.pad, "data-stap": String(stap),
      title: stap < 0 ? "Omhoog" : "Omlaag", "aria-label": `${i.naam} ${stap < 0 ? "omhoog" : "omlaag"}`,
      ...((stap < 0 ? n === 0 : n === boeken.length - 1) ? { disabled: "" } : {}),
      onclick: () => verplaatsBoek(i.pad, stap),
    }, stap < 0 ? "↑" : "↓");
  const rij = (i, n) => sorteren
    ? el("div", { class: "sorteerrij" }, el("span", { class: "tekst", title: i.naam }, i.naam), pijl(i, n, -1), pijl(i, n, 1))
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
  lijst = { aantekeningen: "leeslijst", bijgewerkt: String(lijst.bijgewerkt || ""), boeken: lijst.boeken.filter(geldig) };
  const bekend = new Set(gesorteerdeBoeken().map((b) => b.pad));
  const nieuw = bekend.size ? lijst.boeken.filter((b) => !bekend.has(b.pad)).length : 0;
  schrijf(SLEUTEL.leeslijst, lijst);
  // Volgorde vastleggen: nieuwe boeken staan nu onderaan en blijven daar, ook na een volgende keer plakken.
  schrijf(SLEUTEL.boekvolgorde, gesorteerdeBoeken().map((b) => b.pad));
  renderLeeslijst();
  renderActies();
  toast(`Lijst bijgewerkt: ${lijst.boeken.length} boeken${nieuw ? `, ${nieuw} nieuw onderaan` : ""}`);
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
const smalMedia = matchMedia("(max-width: 899px)");
const smal = () => smalMedia.matches;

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
// Met "nieuweRij: true" begint een actie een eigen rij (bijv. 👊💪👍 onder de taken).
function kolommenVoor(aantal) {
  return Math.ceil(aantal / Math.ceil(aantal / 6));
}
function rijen(acties) {
  const blokken = [];
  for (const a of acties) {
    const icoon = !!a.alleenIcoon;
    const laatste = blokken.at(-1);
    if (laatste && laatste.icoon === icoon && !a.nieuweRij) laatste.acties.push(a);
    else blokken.push({ icoon, acties: [a] });
  }
  return blokken.map(({ icoon, acties }) =>
    el("div", icoon ? { class: "groep iconen", style: `grid-template-columns: repeat(${kolommenVoor(acties.length)}, 1fr)` } : { class: "groep" },
      ...acties.map((a) =>
        el("button", { class: "actie", title: a.naam, "aria-label": a.naam, onclick: () => voerUit(a) },
          el("span", { class: "ico" }, a.icoon || "•"), ...(icoon ? [] : [a.naam])))));
}

// ── Snelmenu ───────────────────────────────────────────────────
// Balk onder de notitie met alleen de emoji van de acties die je zelf kiest (Instellingen).
// De keuze verwijst naar de naam van een actie; een naam die niet (meer) bestaat, wordt overgeslagen.
function snelkeuze() {
  const k = leesJSON(SLEUTEL.snelmenu, []);
  return Array.isArray(k) ? k.filter((n) => typeof n === "string") : [];
}
// Verticaal vegen (of scrollen) over de balk wisselt tussen de acties en de boeken (📚).
let snelModus = "acties";
function renderSnelmenu() {
  const gekozen = new Set(snelkeuze());
  const acties = instellingen.acties.filter((a) => gekozen.has(a.naam));
  const boeken = gesorteerdeBoeken();
  if (!boeken.length) snelModus = "acties";
  // Geen focuswissel: de notitie (en het toetsenbord) blijft actief.
  const knop = (eigenschappen, ...inhoud) =>
    el("button", { type: "button", onmousedown: (e) => e.preventDefault(), ...eigenschappen }, ...inhoud);
  const balk = $("#snelmenu");
  balk.replaceChildren(...(snelModus === "boeken"
    ? [el("span", { class: "snelkop", "aria-hidden": "true" }, "📚"),
       ...boeken.map((b) => knop({ class: "actie boek", title: `Toevoegen aan ${b.naam}`, onclick: () => voegToeAan(b) },
         el("span", { class: "tekst" }, b.naam)))]
    : acties.map((a) => knop({ class: "actie", title: a.naam, "aria-label": a.naam, onclick: () => voerUit(a) },
         el("span", { class: "ico" }, a.icoon || "•")))));
  balk.hidden = !acties.length;
  document.body.classList.toggle("met-snelmenu", acties.length > 0);
}
function wisselSnelmenu() {
  if (snelModus === "acties" && !gesorteerdeBoeken().length) return toast("Nog geen boeken: zie Acties › Boeken");
  snelModus = snelModus === "acties" ? "boeken" : "acties";
  renderSnelmenu();
  $("#snelmenu").scrollLeft = 0;
}
{
  const balk = $("#snelmenu");
  // Aanraken: een duidelijk verticale veeg (omlaag of omhoog); horizontaal blijft gewoon schuiven.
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
    if (Math.abs(dy) > 30 && Math.abs(dy) > 1.5 * Math.abs(dx)) wisselSnelmenu();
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
    if (!gewisseld && Math.abs(som) > 40) { gewisseld = true; wisselSnelmenu(); }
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
function toast(tekst, knop = "", bijKlik = null) {
  const t = $("#toast");
  t.querySelector("span").textContent = tekst;
  const b = t.querySelector("button");
  b.textContent = knop;
  b.onclick = () => { t.hidden = true; bijKlik?.(); };
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, knop ? 7000 : 3000);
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
    bouwUri(a, "Test\nregel");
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

// ── Opsommingen ────────────────────────────────────────────────
// Na Enter op een regel met "- ", "* ", "+ ", "• ", "1. " of "1) " (ook met "[ ] ") komt hetzelfde
// teken of het volgende nummer op de nieuwe regel. Enter op een leeg item haalt het teken weg.
// Dit gebeurt ná de gewone Enter (input-gebeurtenis), zodat autocorrectie op iOS gewoon werkt.
const LIJSTREGEL = /^(\s*)(?:([-*+•])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?(.*)$/;
function zetTekstIn(van, tot, tekst) {
  editor.setSelectionRange(van, tot);
  // execCommand houdt ongedaan maken (⌘Z) intact; anders gewoon vervangen.
  const gelukt = tekst ? document.execCommand("insertText", false, tekst) : document.execCommand("delete");
  if (!gelukt) {
    editor.setRangeText(tekst, van, tot, "end");
    editor.dispatchEvent(new Event("input"));
  }
}
// Arceren (⌘H of ⌘⇧H, teken "==") en vet (⌘B, teken "**"): het teken om de selectie, of weghalen als het er al
// omheen staat. Zonder selectie: ==|== of **|**. Over meerdere regels: per regel, na een eventueel kopje-,
// opsommings- of nummerteken (anders is het geen lijst meer).
const REGELBEGIN = /^(\s*(?:#{1,6}\s+|(?:[-*+•]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?)(.*?)(\s*)$/;
function wisselOpmaak(teken) {
  const n = teken.length;
  const t = editor.value;
  let a = editor.selectionStart;
  let b = editor.selectionEnd;
  while (a < b && /\s/.test(t[a])) a++; // spatie of regeleinde aan de rand van de selectie niet meenemen
  while (b > a && /\s/.test(t[b - 1])) b--;
  const sel = t.slice(a, b);
  if (sel.includes("\n")) {
    const regels = sel.split("\n").map((r) => REGELBEGIN.exec(r));
    const gevuld = regels.filter((m) => m[2]);
    const weg = gevuld.length > 0 && gevuld.every((m) => m[2].length >= 2 * n && m[2].startsWith(teken) && m[2].endsWith(teken));
    const nieuw = regels.map(([, begin, kern, eind]) =>
      !kern ? begin + eind : begin + (weg ? kern.slice(n, -n) : teken + kern + teken) + eind).join("\n");
    zetTekstIn(a, b, nieuw);
    editor.setSelectionRange(a, a + nieuw.length);
  } else if (a >= n && t.slice(a - n, a) === teken && t.slice(b, b + n) === teken) {
    zetTekstIn(a - n, b + n, sel);
    editor.setSelectionRange(a - n, b - n);
  } else if (sel.length >= 2 * n && sel.startsWith(teken) && sel.endsWith(teken)) {
    zetTekstIn(a, b, sel.slice(n, -n));
    editor.setSelectionRange(a, b - 2 * n);
  } else {
    zetTekstIn(a, b, teken + sel + teken);
    editor.setSelectionRange(a + n, b + n);
  }
}
function vervolgLijst() {
  const pos = editor.selectionStart;
  const tekst = editor.value;
  if (pos !== editor.selectionEnd || tekst[pos - 1] !== "\n") return;
  const begin = tekst.lastIndexOf("\n", pos - 2) + 1;
  const m = tekst.slice(begin, pos - 1).match(LIJSTREGEL);
  if (!m) return;
  const [, inspring, teken, nummer, scheiding, spatie, vakje, rest] = m;
  const einde = tekst.indexOf("\n", pos);
  const naCursor = tekst.slice(pos, einde < 0 ? tekst.length : einde);
  if (!rest.trim() && !naCursor.trim()) return zetTekstIn(begin, pos, ""); // leeg item: lijst stoppen
  zetTekstIn(pos, pos, inspring + (teken || `${Number(nummer) + 1}${scheiding}`) + spatie + (vakje ? "[ ] " : ""));
}
const isEnter = (e) => e.inputType === "insertLineBreak" || e.inputType === "insertParagraph" || (e.inputType === "insertText" && e.data === "\n");

// ── Gebeurtenissen ─────────────────────────────────────────────
editor.addEventListener("input", (e) => {
  if (isEnter(e) && !e.isComposing) vervolgLijst();
  const n = huidige();
  n.tekst = editor.value;
  n.aangepast = Date.now();
  toonOpmaak();
  telTekst();
  bewaarStraks();
});
$("#btnLijst").addEventListener("click", () => wisselPaneel("lijst"));
$("#btnActies").addEventListener("click", () => wisselRechts("acties"));
$("#btnVerversLeeslijst").addEventListener("click", () =>
  openUri(`obsidian://adv-uri?vault=${enc(instellingen.kluis)}&filepath=${enc(LEESLIJST_NOTITIE)}`));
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
  const start = editor.selectionStart ?? editor.value.length;
  const eind = editor.selectionEnd ?? start;
  const achteraan = start === editor.value.length && editor.value && !editor.value.endsWith("\n");
  editor.setRangeText((achteraan ? "\n" : "") + tekst, start, eind, "end");
  editor.dispatchEvent(new Event("input"));
  editor.focus();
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
document.querySelectorAll(".segment button").forEach((b) =>
  b.addEventListener("click", () => {
    tab = b.dataset.tab;
    document.querySelectorAll(".segment button").forEach((x) => x.classList.toggle("actief", x === b));
    renderLijst();
  })
);
$("#zoek").addEventListener("input", (e) => { zoekterm = e.target.value.trim(); renderLijst(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && smal()) sluitPanelen();
  // In de notitie: ⌘H of ⌘⇧H = arceren, ⌘B = vet. Zonder preventDefault gaat ⌘⇧H naar de startpagina.
  // (⌘H verbergt op de Mac de app, tenzij "Verberg …" in Systeeminstellingen een andere toets heeft.)
  if (e.metaKey && !e.ctrlKey && !e.altKey && document.activeElement === editor && !dlg.open) {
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
  }
});
window.addEventListener("pagehide", bewaar);
// Terug naar het venster (bijv. ⌘Tab op de Mac): cursor weer in de notitie.
window.addEventListener("focus", () => cursorInNotitie());
// Een tweede venster (bijv. op de Mac) houdt zo dezelfde stand bij.
window.addEventListener("storage", (e) => {
  if (e.key === SLEUTEL.thema) toonThema();
  if (e.key === SLEUTEL.notities) {
    notities = leesJSON(SLEUTEL.notities, []);
    if (document.activeElement !== editor) toonHuidige();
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
smalMedia.addEventListener("change", pasWeergaveToe);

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
// ander veld zit, Instellingen open is of een paneel over de notitie ligt.
// Op iPhone en iPad laat iOS het toetsenbord zonder tik niet verschijnen.
function cursorInNotitie({ naarEinde = false } = {}) {
  if (dlg.open || document.hidden) return;
  if (smal() && document.body.matches(".lijst-open, .acties-open")) return;
  const actief = document.activeElement;
  if (actief && actief !== editor && actief.matches("input, textarea, select")) return;
  editor.focus({ preventScroll: true });
  if (naarEinde) {
    const eind = editor.value.length;
    editor.setSelectionRange(eind, eind);
    editor.scrollTop = editor.scrollHeight;
  }
}

// ── Start ──────────────────────────────────────────────────────
opruimen();
nieuwNaPauze(null);
toonHuidige();
bewaar();
renderActies();
pasWeergaveToe();
cursorInNotitie({ naarEinde: true });
navigator.storage?.persist?.().catch(() => {});
if ("serviceWorker" in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
  // Is er een nieuwe versie geïnstalleerd, dan één keer herladen zodat je die meteen ziet.
  const hadVersie = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadVersie) { bewaar(); location.reload(); }
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
