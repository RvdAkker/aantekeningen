// Draaien: node --test
import test from "node:test";
import assert from "node:assert/strict";
import {
  maakOpdracht, opdrachtAchteraan, uriVan, zetInKluis, zonderVragen, onderKop, achteraan, padDagnotitie, datumNaam,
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

test("templates: niet in de kluis, en alleen stil als het template niets vraagt", async () => {
  const kluis = nepKluis();
  assert.equal(await zetInKluis(maakOpdracht(TAAK, "x", NU), kluis), false);
  assert.equal(kluis.inhoud.size, 0);
  assert.equal(zonderVragen(maakOpdracht(TAAK, "x", NU)), true);
  assert.equal(zonderVragen(maakOpdracht({ ...TAAK, extra: { vorm: "bit" } }, "x", NU)), true);
  assert.equal(zonderVragen(maakOpdracht({ ...TAAK, extra: undefined }, "x", NU)), false);
  assert.equal(zonderVragen(maakOpdracht(LOG, "x", NU)), true);
});
