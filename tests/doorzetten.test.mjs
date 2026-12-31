// Draaien: node --test
import test from "node:test";
import assert from "node:assert/strict";
import {
  maakOpdracht, opdrachtAchteraan, uriVan, zetInKluis, zonderVragen, onderKop, achteraan, padDagnotitie, datumNaam,
  metKorteTitel,
} from "../doorzetten.js";

const NU = new Date(2026, 11, 22, 9, 5, 7); // dinsdag 22 december 2026, 09:05:07
// Een kluis in het geheugen. "voorSchrijven" bootst na dat Obsidian of iCloud er net tussendoor komt.
function nepKluis(bestanden = {}, voorSchrijven = () => {}) {
  const inhoud = new Map(Object.entries(bestanden));
  return {
    inhoud,
    lees: async (pad) => inhoud.get(pad) ?? null,
    schrijf: async (pad, tekst, oud) => {
      voorSchrijven(inhoud, pad);
      if ((inhoud.get(pad) ?? null) !== oud) return false;
      inhoud.set(pad, tekst);
      return true;
    },
  };
}
const IDEE = { naam: "Goed idee", soort: "notitie", map: "1. Persoonlijk/6.💡ideeën", link: "⭕️ Bron - goedidee" };
const LOG = { naam: "Aantekening", soort: "dagnotitie", kop: "LOG" };
const TAAK = { naam: "Must-do", soort: "template", template: "x/✅ Taak.md", extra: { prio: "1", snel: "ja" } };

test("URI's blijven zoals Advanced URI en de templates ze verwachten", () => {
  assert.equal(uriVan(maakOpdracht(TAAK, "50% & meer", NU), "Mijn kluis"),
    "obsidian://adv-uri?vault=Mijn%20kluis&commandid=templater-obsidian%3Acreate-x%2F%E2%9C%85%20Taak.md&text=50%2525%2520%2526%2520meer&bron=aantekeningenapp&prio=1&snel=ja");
  assert.equal(uriVan(maakOpdracht(LOG, "- een\n\n* twee", NU), "K"),
    "obsidian://adv-uri?vault=K&daily=true&heading=LOG&mode=append&data=" + encodeURIComponent("- 09:05: een\n- 09:05: twee"));
  assert.equal(uriVan(opdrachtAchteraan("b/Boek.md", "citaat"), "K"),
    "obsidian://adv-uri?vault=K&filepath=b%2FBoek.md&mode=append&data=-%20citaat");
  assert.match(uriVan(maakOpdracht(IDEE, "Titel", NU), "K"), /&filepath=1\.%20Persoonlijk.*Titel\.md&data=.*&mode=new$/);
});

test("nieuwe notitie: inhoud, en een nummer als de naam al bestaat", async () => {
  const kluis = nepKluis();
  const opdracht = maakOpdracht(IDEE, "Een/idee?\nmet uitleg", NU);
  assert.equal(await zetInKluis(opdracht, kluis), true);
  assert.equal(await zetInKluis({ ...opdracht, inhoud: "tweede" }, kluis), true);
  const map = "1. Persoonlijk/6.💡ideeën/";
  assert.deepEqual([...kluis.inhoud.keys()], [map + "Een idee.md", map + "Een idee 1.md"]);
  assert.equal(kluis.inhoud.get(map + "Een idee.md"),
    "---\naangemaakt: 2026-12-22, 09:05:07\naangepast: 2026-12-22, 09:05:07\nstatus: aangemaakt\n---\n# Een/idee?\n\nmet uitleg\n\n[[⭕️ Bron - goedidee]]\n");
});

const LANG = "Mijn buurman maait elke zondag om zeven uur zijn gras, en dan denk ik altijd: wie heeft jou ooit verteld dat dit een goed idee was? " + "En dan nog een heel verhaal. ".repeat(20).trim();
const KORT = "Mijn buurman maait elke zondag om zeven uur zijn gras, en dan denk ik altijd: wie heeft jou ooit…";

test("te lange eerste regel: korte titel, met de hele tekst eronder", () => {
  assert.equal(metKorteTitel(LANG + "\nregel 2"), `${KORT}\n${LANG}\nregel 2`);
  assert.equal(metKorteTitel("x".repeat(100) + "\nrest"), "x".repeat(100) + "\nrest"); // past nog precies
  assert.equal(metKorteTitel("kort\n" + LANG), "kort\n" + LANG); // alleen de eerste regel telt
  const link = "https://voorbeeld.nl/" + "a".repeat(200);
  assert.equal(metKorteTitel(link), `${link.slice(0, 99)}…\n${link}`);
  // Emoji tellen voor meer bytes; nooit een halve
  const [titel] = metKorteTitel("😀".repeat(80)).split("\n");
  assert.equal(titel, "😀".repeat(49) + "…");
  assert.ok(new TextEncoder().encode(titel).length <= 200);
});

test("lange tekst: bij een template en een gewone notitie, niet bij dagnotitie en boek", async () => {
  const uri = uriVan(maakOpdracht({ ...TAAK, extra: { vorm: "beat" } }, LANG, NU), "K");
  assert.equal(decodeURIComponent(new URLSearchParams(uri.split("?")[1]).get("text")), `${KORT}\n${LANG}`);
  const idee = maakOpdracht(IDEE, LANG, NU);
  assert.equal(idee.pad, `1. Persoonlijk/6.💡ideeën/${KORT.replace(":", "")}.md`);
  assert.ok(idee.inhoud.endsWith(`\n# ${KORT}\n\n${LANG}\n\n[[⭕️ Bron - goedidee]]\n`));
  assert.equal(maakOpdracht(LOG, LANG, NU).regels, `- 09:05: ${LANG}`);
  assert.equal(opdrachtAchteraan("b.md", LANG).regels, `- ${LANG}`);
  const kluis = metTemplate();
  await zetInKluis(maakOpdracht(TAAK, LANG, NU), kluis);
  const [[pad, inhoud]] = nieuwIn(kluis);
  assert.equal(pad, `3. Taken/✅ ${KORT.replace(":", "")}.md`);
  assert.ok(inhoud.includes(LANG));
});

test("dagnotitie: onder de juiste kop, in de map en notatie van Obsidian", async () => {
  const kluis = nepKluis({
    ".obsidian/daily-notes.json": '{"folder":"dag/","format":"YYYY/MM/YYYY-MM-DD"}',
    "dag/2026/12/2026-12-22.md": "# Dag\n## LOG\n- 08:00: eerder\n\n## Reflecties\n",
  });
  assert.equal(await zetInKluis(maakOpdracht(LOG, "nu dit", NU), kluis), true);
  assert.equal(kluis.inhoud.get("dag/2026/12/2026-12-22.md"), "# Dag\n## LOG\n- 08:00: eerder\n- 09:05: nu dit\n\n## Reflecties\n");
});

test("dagnotitie bestaat nog niet: Obsidian moet hem maken, er komt geen bestand bij", async () => {
  const kluis = nepKluis();
  assert.equal(await zetInKluis(maakOpdracht(LOG, "x", NU), kluis), false);
  assert.equal(kluis.inhoud.size, 0);
});

test("dagnotitie zonder de kop: fout, bestand blijft gelijk", async () => {
  const kluis = nepKluis({ "2026-12-22.md": "# Dag\n" });
  await assert.rejects(zetInKluis(maakOpdracht(LOG, "x", NU), kluis), /kop "LOG"/);
  assert.equal(kluis.inhoud.get("2026-12-22.md"), "# Dag\n");
});

test("Periodic Notes gaat voor, maar alleen als de plugin en de dagnotities aanstaan", async () => {
  const pn = (enabled) => JSON.stringify({ daily: { enabled, folder: "pn", format: "" } });
  const kern = '{"folder":"kern"}';
  const pad = (b) => padDagnotitie(nepKluis(b), NU);
  assert.equal(await pad({ ".obsidian/community-plugins.json": '["periodic-notes"]', ".obsidian/plugins/periodic-notes/data.json": pn(true), ".obsidian/daily-notes.json": kern }), "pn/2026-12-22.md");
  assert.equal(await pad({ ".obsidian/community-plugins.json": '["periodic-notes"]', ".obsidian/plugins/periodic-notes/data.json": pn(false), ".obsidian/daily-notes.json": kern }), "kern/2026-12-22.md");
  assert.equal(await pad({ ".obsidian/community-plugins.json": "[]", ".obsidian/plugins/periodic-notes/data.json": pn(true), ".obsidian/daily-notes.json": kern }), "kern/2026-12-22.md");
  assert.equal(await pad({ ".obsidian/daily-notes.json": "kapot" }), "2026-12-22.md");
});

test("datumnotatie: gangbare onderdelen, onbekend = null", () => {
  assert.equal(datumNaam(NU, "YYYYMMDD"), "20261222");
  assert.equal(datumNaam(NU, "D MMMM YYYY, dddd [dag]"), "22 december 2026, dinsdag dag");
  assert.equal(datumNaam(NU, "GGGG-[W]WW"), null);
  assert.equal(datumNaam(NU, "MMM"), null);
});

test("onder de kop: randgevallen", () => {
  assert.equal(onderKop("## LOG", "LOG", "- a"), "## LOG\n- a\n");
  assert.equal(onderKop("## LOG\n", "LOG", "- a"), "## LOG\n- a\n");
  assert.equal(onderKop("## LOG\n\n\n## B\n", "LOG", "- a"), "## LOG\n- a\n\n\n## B\n");
  assert.equal(onderKop("## LOG\n### Sub\n- s\n", "LOG", "- a"), "## LOG\n- a\n### Sub\n- s\n");
  assert.equal(onderKop("## LOG ##\r\n- x\r\n## B", "LOG", "- a"), "## LOG ##\r\n- x\r\n- a\n## B");
  // Een kop in een codeblok telt niet, #tag ook niet
  assert.equal(onderKop("```\n## LOG\n```\n## LOG\n#tag\n~~~\n# nee\n~~~\n## B", "LOG", "- a"), "```\n## LOG\n```\n## LOG\n#tag\n~~~\n# nee\n~~~\n- a\n## B");
  assert.throws(() => onderKop("## LOGBOEK\n", "LOG", "- a"));
});

test("achteraan: altijd op een eigen regel", () => {
  assert.equal(achteraan("", "- a"), "- a\n");
  assert.equal(achteraan("x", "- a"), "x\n- a\n");
  assert.equal(achteraan("x\n", "- a"), "x\n- a\n");
});

test("boek: toevoegen, en geen nieuw bestand als het boek weg is", async () => {
  const kluis = nepKluis({ "b/Boek.md": "# Boek\n" });
  assert.equal(await zetInKluis(opdrachtAchteraan("b/Boek.md", "een\n- twee"), kluis), true);
  assert.equal(kluis.inhoud.get("b/Boek.md"), "# Boek\n- een\n- twee\n");
  await assert.rejects(zetInKluis(opdrachtAchteraan("b/Weg.md", "x"), kluis), /ververs de lijst/);
  assert.equal(kluis.inhoud.has("b/Weg.md"), false);
});

test("komt er iemand tussendoor, dan blijft die wijziging staan", async () => {
  let keer = 0;
  const kluis = nepKluis({ "b.md": "oud\n" }, (inhoud, pad) => { if (!keer++) inhoud.set(pad, "oud\nvan Obsidian\n"); });
  assert.equal(await zetInKluis(opdrachtAchteraan("b.md", "van mij"), kluis), true);
  assert.equal(kluis.inhoud.get("b.md"), "oud\nvan Obsidian\n- van mij\n");
});

// Een verzonnen template met de onderdelen die in de kluis voorkomen: het blok "Externe invoer", vragen met een lijst,
// met bestanden en met vrije tekst, datums, en een titel als los veld in de frontmatter.
const TEMPLATE = String.raw`<%*
 const params = { ...app?.plugins?.plugins?.["obsidian-advanced-uri"]?.lastParameters };
 let ext = params.text ?? "";
 try { ext = decodeURIComponent(ext); } catch (e) { /* al gedecodeerd */ }
 const titel = ext.split("\n")[0] || await tp.system.prompt("Titel?")
 const project = (await tp.system.suggester((b) => b.basename, app.vault.getMarkdownFiles().filter((b) => b.path), false, "Project?")).basename
 const tijd = await tp.system.suggester(["5", "10"], ["5", "10"], false, "Tijd?")
 titleName = "✅ " + titel
 await tp.file.rename(titleName)
 await tp.file.move("3. Taken/" + titleName);
-%>
---
aangemaakt: <% tp.file.creation_date("YYYY-MM-DD") %>, <% tp.file.creation_date("HH:mm:ss") %>
bron: <% params.bron %>
prioriteit: <% params.prio ? '"' + params.prio + '"' : "" %>
domein: "[[<% project %>]]"
persoon:
   - "[[<% project %>]]"
tijd:<% tijd ? " " + tijd : "" %>
titel: <% titel %>
---
# <% titel %>
Project: [[<% project %>]]
<% ext.split("\n").slice(1).join("\n") %>
`;
const metTemplate = (template = TEMPLATE, extra = {}) => nepKluis({ [TAAK.template]: template, ...extra });
const nieuwIn = (kluis) => [...kluis.inhoud].filter(([pad]) => pad !== TAAK.template);

test("template: ingevuld in de kluis, met lege velden waar het iets vraagt", async () => {
  const kluis = metTemplate();
  assert.equal(await zetInKluis(maakOpdracht(TAAK, "Jan mailen\n50% & <% meer %>", NU), kluis), true);
  assert.deepEqual(nieuwIn(kluis), [["3. Taken/✅ Jan mailen.md", `---
aangemaakt: 2026-12-22, 09:05:07
bron: aantekeningenapp
prioriteit: "1"
domein:
persoon:
tijd:
titel: Jan mailen
---
# Jan mailen
Project: [[]]
50% & <% meer %>
`]]);
});

test("template: alsLeeg vult alleen een eigenschap die leeg bleef", async () => {
  const kop = '---\ngelezen: <% tp.system.cursor ?? "" %>\nlijst:\n  - a\nvol: ja\n---\ngelezen:\n';
  const kluis = metTemplate('<%* await tp.file.move("a/b") -%>\n' + kop);
  const boek = { ...TAAK, alsLeeg: { gelezen: "false", lijst: "x", vol: "x" } };
  assert.equal(await zetInKluis(maakOpdracht(boek, "t", NU), kluis), true);
  assert.equal(kluis.inhoud.get("a/b.md"), "---\ngelezen: false\nlijst:\n  - a\nvol: ja\n---\ngelezen:\n");
  assert.equal(uriVan(maakOpdracht(boek, "t", NU), "K"), uriVan(maakOpdracht(TAAK, "t", NU), "K")); // Obsidian vraagt het zelf
});

test("template: een lastige titel geeft een geldige naam en leesbare eigenschappen", async () => {
  const kluis = metTemplate();
  await zetInKluis(maakOpdracht(TAAK, 'Let op: [[Jan]] "km/uur"', NU), kluis);
  const [[pad, inhoud]] = nieuwIn(kluis);
  assert.equal(pad, "3. Taken/✅ Let op Jan km uur.md");
  assert.match(inhoud, /\ntitel: "Let op: \[\[Jan\]\] \\"km\/uur\\""\n/);
  assert.match(inhoud, /\n# Let op: \[\[Jan\]\] "km\/uur"\n/);
});

test("template: een bestaande notitie blijft staan", async () => {
  const kluis = metTemplate(TEMPLATE, { "3. Taken/✅ Jan.md": "van Remco" });
  assert.equal(await zetInKluis(maakOpdracht(TAAK, "Jan", NU), kluis), true);
  assert.equal(kluis.inhoud.get("3. Taken/✅ Jan.md"), "van Remco");
  assert.ok(kluis.inhoud.has("3. Taken/✅ Jan 1.md"));
});

test("template: witruimte rond de tags zoals bij Templater", async () => {
  const kluis = metTemplate('<%* await tp.file.move("a/b") -%>\n1\n\n<%_ "x" _%>\n\n2\n<%- "y" %>\n');
  assert.equal(await zetInKluis(maakOpdracht(TAAK, "t", NU), kluis), true);
  assert.equal(kluis.inhoud.get("a/b.md"), "1x2y\n");
});

test("template dat de app niet aankan of dat er niet is: Obsidian moet het doen", async () => {
  const kan = '<%* await tp.file.move("a/b") %>';
  for (const template of [
    kan + '<% await tp.web.daily_quote() %>', // onderdeel dat er niet is
    kan + '<% tp.date.now("YYYY-MM-DD", 7) %>', // andere dag
    kan + '<% tp.date.now("GGGG") %>', // onbekende notatie
    kan + "<%+ tp.file.title %>",
    kan + "<%* return; %>",
    kan + "<% dit is geen code %>",
    "geen plek opgegeven",
  ]) {
    const kluis = metTemplate(template);
    assert.equal(await zetInKluis(maakOpdracht(TAAK, "x", NU), kluis), false, template);
    assert.equal(nieuwIn(kluis).length, 0, template);
  }
  assert.equal(await zetInKluis(maakOpdracht(TAAK, "x", NU), nepKluis()), false);
});

test("via Obsidian: alleen stil als het template niets vraagt", () => {
  assert.equal(zonderVragen(maakOpdracht(TAAK, "x", NU)), true);
  assert.equal(zonderVragen(maakOpdracht({ ...TAAK, extra: { vorm: "bit" } }, "x", NU)), true);
  assert.equal(zonderVragen(maakOpdracht({ ...TAAK, extra: undefined }, "x", NU)), false);
  assert.equal(zonderVragen(maakOpdracht(LOG, "x", NU)), true);
});
