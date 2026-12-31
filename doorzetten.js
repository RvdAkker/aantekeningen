// Doorzetten naar Obsidian, zonder scherm (geen DOM), zodat het los te testen is (tests/doorzetten.test.mjs).
// Eerst wat er moet gebeuren (een opdracht), dan hoe:
//   uriVan()      → een Advanced URI; die opent Obsidian (de webapp kan niet anders).
//   zetInKluis()  → rechtstreeks in de kluismap, op de achtergrond (alleen de echte app, zie native/).
// Opdrachten:
//   { soort: "nieuw", pad, inhoud }             nieuw bestand; bestaat het al, dan met een nummer erachter
//   { soort: "achteraan", pad, regels }         achteraan een bestaand bestand
//   { soort: "dagnotitie", kop, regels, nu }    onder een kop in de dagnotitie van "nu"
//   { soort: "template", template, tekst, extra, alsLeeg, nu } nieuw bestand volgens een Templater-template uit
//     de kluis; alsLeeg = wat er zonder Obsidian in een eigenschap komt die leeg blijft

import { vulTemplate } from "./templater.js";

const enc = encodeURIComponent;
export const twee = (g) => String(g).padStart(2, "0");
export const tijd = (d) => `${twee(d.getHours())}:${twee(d.getMinutes())}`;
export const stempel = (d) => `${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}, ${tijd(d)}:${twee(d.getSeconds())}`;
const zonderSchuine = (map) => (map || "").replace(/^\/+|\/+$/g, "");

// Een bestandsnaam mag van iOS en macOS hooguit 255 bytes zijn (een emoji telt voor 4 of meer). Met 200 blijft er ruimte
// over voor wat een template of een voorvoegsel erbij zet.
const NAAM_BYTES = 200;
const telBytes = (s) => new TextEncoder().encode(s).length;
function kapAf(s, tekens, bytes) {
  const uit = [...s].slice(0, tekens);
  while (telBytes(uit.join("")) > bytes) uit.pop();
  return uit.join("");
}
// Bestandsnaam = eerste regel zonder tekens die Obsidian of iOS niet toestaan.
export function schoneNaam(s) {
  const naam = s.replace(/^#+\s*/, "").replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim();
  return kapAf(naam, Infinity, NAAM_BYTES).trim();
}
// De eerste regel wordt titel én bestandsnaam. Is die te lang (een ingesproken stuk zonder regeleinde), dan komt er een
// ingekorte titel boven, tot een heel woord en met "…", en staat de hele tekst eronder. Er valt dus niets weg.
const TITEL_TEKENS = 100;
export function metKorteTitel(tekst) {
  const eerste = tekst.split("\n", 1)[0].trimEnd();
  if (kapAf(eerste, TITEL_TEKENS, NAAM_BYTES) === eerste) return tekst;
  let titel = kapAf(eerste, TITEL_TEKENS - 1, NAAM_BYTES - telBytes("…"));
  const heelWoord = titel.search(/\s\S*$/);
  // Eén lang woord, zoals een link: gewoon afkappen.
  if (/\S/.test(eerste[titel.length]) && heelWoord > titel.length / 2) titel = titel.slice(0, heelWoord);
  return `${titel.replace(/[\s.,;:!?-]+$/, "")}…\n${tekst}`;
}

// Opsommingsteken aan het begin van een regel weg; dagnotitie en boeken zetten er zelf "- " voor.
const zonderTeken = (regel) => regel.trim().replace(/^[-*+•](\s+|$)/, "").trim();
const opsomming = (tekst, voor) => tekst.split("\n").map(zonderTeken).filter(Boolean).map((r) => voor + r).join("\n");

// ── Wat er moet gebeuren ───────────────────────────────────────
export function maakOpdracht(actie, tekst, nu = new Date()) {
  switch (actie.soort) {
    case "template":
      if (!actie.template) throw new Error(`"${actie.naam}" mist "template"`);
      return { soort: "template", template: actie.template, tekst: metKorteTitel(tekst), extra: { ...actie.extra }, alsLeeg: { ...actie.alsLeeg }, nu };
    case "dagnotitie":
      if (!actie.kop) throw new Error(`"${actie.naam}" mist "kop"`);
      return { soort: "dagnotitie", kop: actie.kop, regels: opsomming(tekst, `- ${tijd(nu)}: `), nu };
    case "notitie": {
      const [eerste, ...rest] = metKorteTitel(tekst).split("\n");
      const naam = schoneNaam(eerste) || `Aantekening ${stempel(nu).replace(/[,:]/g, "")}`;
      const map = zonderSchuine(actie.map);
      const links = [].concat(actie.link || []).map((l) => `[[${l}]]`).join(" ");
      const delen = [
        `---\naangemaakt: ${stempel(nu)}\naangepast: ${stempel(nu)}\nstatus: aangemaakt\n---\n# ${eerste.trim()}`,
        rest.join("\n").trim(),
        links,
      ];
      return {
        soort: "nieuw",
        pad: `${map ? map + "/" : ""}${actie.voorvoegsel || ""}${naam}.md`,
        inhoud: delen.filter(Boolean).join("\n\n") + "\n",
      };
    }
    default:
      throw new Error(`onbekende soort "${actie.soort}" bij "${actie.naam}"`);
  }
}
// De notitie als opsomming achteraan een bestaande notitie (boeken).
export const opdrachtAchteraan = (pad, tekst) => ({ soort: "achteraan", pad, regels: opsomming(tekst, "- ") });

// ── Via Obsidian: Advanced URI ─────────────────────────────────
export function uriVan(o, kluisnaam) {
  const basis = `obsidian://adv-uri?vault=${enc(kluisnaam)}`;
  switch (o.soort) {
    case "template": {
      let uri = `${basis}&commandid=${enc("templater-obsidian:create-" + o.template)}`;
      for (const [k, v] of Object.entries(paramsVan(o))) uri += `&${enc(k)}=${enc(v)}`;
      return uri;
    }
    case "dagnotitie":
      return `${basis}&daily=true&heading=${enc(o.kop)}&mode=append&data=${enc(o.regels)}`;
    case "nieuw":
      return `${basis}&filepath=${enc(o.pad)}&data=${enc(o.inhoud)}&mode=new`;
    case "achteraan":
      return `${basis}&filepath=${enc(o.pad)}&mode=append&data=${enc(o.regels)}`;
  }
}
// Wat een template meekrijgt. De tekst is al gecodeerd en gaat in de URI dus dubbel gecodeerd mee: Obsidian decodeert
// één keer, het template de tweede keer. Zo komen tekens als % en & altijd heel aan.
// "bron" vult in de taaktemplates het veld "brontaak"; "snel=ja" slaat daar de vragen over project, tijd en motivatie over.
const paramsVan = (o) => ({ text: enc(o.tekst), bron: "aantekeningenapp", ...o.extra });
// Stelt Obsidian hierbij zeker geen vraag? Dan hoeft het op de Mac niet naar voren te komen.
export const zonderVragen = (o) => o.soort !== "template" || o.extra.snel === "ja" || !!o.extra.vorm;

// ── Op de achtergrond: rechtstreeks in de kluismap ─────────────
// kluis = { lees(pad) → tekst of null (bestaat niet), schrijf(pad, tekst, oud) → true of false }.
// schrijf() slaat alleen op als het bestand nog precies "oud" bevat (null = het mag nog niet bestaan). Zo gaat
// er niets verloren als Obsidian of iCloud hetzelfde bestand net wijzigt.
// Geeft true als het in de kluis staat, false als alleen Obsidian dit kan (dan de URI gebruiken).
export async function zetInKluis(o, kluis) {
  switch (o.soort) {
    case "nieuw": {
      const basis = o.pad.replace(/\.md$/, "");
      for (let i = 0; i < 100; i++) {
        if (await kluis.schrijf(i ? `${basis} ${i}.md` : o.pad, o.inhoud, null)) return true;
      }
      throw new Error("er bestaan al 100 notities met deze naam");
    }
    case "achteraan":
      if (await wijzig(kluis, o.pad, (oud) => achteraan(oud, o.regels))) return true;
      throw new Error("deze notitie staat niet meer in de kluis; ververs de lijst");
    case "dagnotitie": {
      // Bestaat de dagnotitie nog niet, dan maakt Obsidian hem, met het eigen template.
      const pad = await padDagnotitie(kluis, o.nu);
      return !!pad && wijzig(kluis, pad, (oud) => onderKop(oud, o.kop, o.regels));
    }
    case "template": {
      const nieuw = await uitTemplate(o, kluis);
      return !!nieuw && zetInKluis(nieuw, kluis);
    }
  }
}
// Het template invullen zonder Obsidian; de vragen erin blijven leeg. null = dit template kan alleen Obsidian aan.
async function uitTemplate(o, kluis) {
  const bron = await kluis.lees(o.template);
  if (bron === null) return null;
  try {
    const { map, naam, inhoud } = await vulTemplate(bron, {
      params: paramsVan(o),
      alsLeeg: o.alsLeeg,
      datum: (notatie) => datumNaam(o.nu, notatie),
      bestaat: async (pad) => (await kluis.lees(pad)) !== null,
    });
    return { soort: "nieuw", pad: `${map}${schoneNaam(naam)}.md`, inhoud };
  } catch (fout) {
    console.warn(`${o.template}: ${fout.message}; nu via Obsidian`);
    return null;
  }
}
async function wijzig(kluis, pad, maak) {
  for (let poging = 0; poging < 5; poging++) {
    const oud = await kluis.lees(pad);
    if (oud === null) return false;
    if (await kluis.schrijf(pad, maak(oud), oud)) return true;
  }
  throw new Error("de notitie wordt net ergens anders gewijzigd; probeer het nog eens");
}

export const achteraan = (tekst, erbij) => `${tekst}${!tekst || tekst.endsWith("\n") ? "" : "\n"}${erbij}\n`;

// Achteraan het stuk onder de kop (tot de volgende kop, van welk niveau ook), vóór de lege regels.
// Een "# …" in een codeblok is geen kop.
export function onderKop(tekst, kop, erbij) {
  const regels = tekst.split("\n");
  let begin = -1;
  let eind = regels.length;
  let hek = "";
  for (let i = 0; i < regels.length; i++) {
    const regel = regels[i].trimEnd();
    const h = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(regel);
    if (hek) {
      if (h && h[1].startsWith(hek) && !h[2]) hek = "";
      continue;
    }
    if (h) { hek = h[1]; continue; }
    const k = /^ {0,3}#{1,6}[ \t]+(.*?)([ \t]+#+)?$/.exec(regel);
    if (!k) continue;
    if (begin >= 0) { eind = i; break; }
    if (k[1].trim() === kop.trim()) begin = i;
  }
  if (begin < 0) throw new Error(`de kop "${kop}" staat niet in de dagnotitie`);
  while (eind > begin + 1 && !regels[eind - 1].trim()) eind--;
  if (eind === regels.length) return achteraan(tekst, erbij); // de kop is de laatste regel, zonder regeleinde
  regels.splice(eind, 0, erbij);
  return regels.join("\n");
}

// Waar de dagnotitie staat: dezelfde instellingen als Advanced URI met daily=true. Eerst de plugin Periodic Notes
// (als die aanstaat, met dagnotities aan), anders de dagnotities van Obsidian zelf. null = datumnotatie die ik niet ken.
export async function padDagnotitie(kluis, nu) {
  const json = async (pad) => {
    const tekst = await kluis.lees(`.obsidian/${pad}`);
    try { return JSON.parse(tekst); } catch { return null; }
  };
  const plugins = await json("community-plugins.json");
  const periodiek = Array.isArray(plugins) && plugins.includes("periodic-notes")
    ? (await json("plugins/periodic-notes/data.json"))?.daily : null;
  const inst = (periodiek?.enabled ? periodiek : await json("daily-notes.json")) ?? {};
  const naam = datumNaam(nu, inst.format || "YYYY-MM-DD");
  const map = zonderSchuine(inst.folder);
  return naam && `${map ? map + "/" : ""}${naam}.md`;
}
// Datumnotatie van Obsidian (moment.js), alleen de gangbare onderdelen. Een onbekende letter = null, geen gok.
export function datumNaam(d, notatie) {
  const naam = (o) => d.toLocaleDateString("nl-NL", o);
  const delen = {
    YYYY: d.getFullYear(), YY: twee(d.getFullYear() % 100),
    MMMM: naam({ month: "long" }), MM: twee(d.getMonth() + 1), M: d.getMonth() + 1,
    DD: twee(d.getDate()), D: d.getDate(), dddd: naam({ weekday: "long" }),
    HH: twee(d.getHours()), H: d.getHours(), mm: twee(d.getMinutes()), m: d.getMinutes(), ss: twee(d.getSeconds()),
  };
  let bekend = true;
  const uit = notatie.trim().replace(/\[([^\]]*)\]|Y+|M+|D+|d+|H+|m+|s+|[A-Za-z]/g, (stuk, letterlijk) => {
    if (letterlijk !== undefined) return letterlijk;
    if (!(stuk in delen)) bekend = false;
    return delen[stuk];
  });
  return bekend ? uit : null;
}
