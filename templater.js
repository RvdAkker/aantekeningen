// Een Templater-template uit de kluis uitvoeren zonder Obsidian (alleen de echte app, zie doorzetten.js). Geen DOM.
// Zo blijft het template de enige plek waar de opmaak staat. De code in het template draait echt, met een kleine
// nabootsing van Templater eromheen:
// - vragen (tp.system.prompt en suggester) krijgen een leeg antwoord; de velden vul je later in Obsidian in;
// - tp.file.rename en tp.file.move bepalen alleen waar de notitie komt; schrijven doet zetInKluis();
// - "params" staat waar Advanced URI ze neerzet, dus het blok "Externe invoer" in de templates werkt gewoon.
// Gebruikt een template iets anders (tp.web, een ander bestand lezen …), dan geeft dit een fout en doet Obsidian het.

const AsyncFunctie = Object.getPrototypeOf(async () => {}).constructor;
const TAG = /<%([-_]?)([*+]?)([\s\S]*?)([-_]?)%>/g;

// datum(notatie) → tekst, of null bij een onbekende notatie; bestaat(pad) → staat dit bestand al in de kluis?
// Geeft { map, naam, inhoud }.
export async function vulTemplate(bron, { params, alsLeeg = {}, datum, bestaat }) {
  let pad = null;
  let naam = null;
  const nu = (notatie = "YYYY-MM-DD", ...anders) => {
    const uit = anders.some((x) => x !== undefined) ? null : datum(notatie);
    if (uit === null) throw new Error(`onbekende datum in het template: ${notatie}`);
    return uit;
  };
  const tp = {
    system: {
      prompt: async (_vraag, standaard) => standaard ?? "",
      // Een keuze uit bestanden (met een functie als eerste argument) geeft een "bestand" zonder naam.
      suggester: async (teksten) => (typeof teksten === "function" ? { basename: "", name: "", path: "" } : ""),
    },
    file: {
      creation_date: nu, last_modified_date: nu, cursor: () => "",
      exists: async (p) => bestaat(p),
      rename: async (n) => { naam = n; },
      move: async (p) => { pad = p; },
    },
    date: { now: nu },
  };
  const app = {
    plugins: { plugins: { "obsidian-advanced-uri": { lastParameters: { ...params } } } },
    vault: { getMarkdownFiles: () => [] },
  };
  const tekst = await new AsyncFunctie("tp", "app", "Notice", "__veld", vertaal(bron))(tp, app, class {}, yamlVeld);
  if (typeof tekst !== "string" || !pad) throw new Error("het template maakt geen notitie");
  // De naam uit rename() kan een / bevatten ("km/uur"); die hoort niet bij de map.
  const vanaf = naam && pad.endsWith(naam) ? pad.length - naam.length : pad.lastIndexOf("/") + 1;
  return { map: pad.slice(0, vanaf), naam: pad.slice(vanaf), inhoud: vulKopAan(tekst, alsLeeg) };
}

// Het template als JavaScript: tekst blijft tekst, <% … %> wordt een waarde, <%* … %> is code.
// Een streepje of _ aan de rand (-%>) haalt daar één regeleinde of alle witruimte weg, net als bij Templater.
function vertaal(bron) {
  const stukken = [];
  let vanaf = 0;
  let trim = "";
  const letterlijk = (tekst, trimEind) => {
    if (trim) tekst = tekst.replace(trim === "_" ? /^\s+/ : /^\r?\n/, "");
    if (trimEind) tekst = tekst.replace(trimEind === "_" ? /\s+$/ : /\r?\n$/, "");
    stukken.push({ tekst });
  };
  for (const m of bron.matchAll(TAG)) {
    if (m[2] === "+") throw new Error("<%+ … %> kan alleen Obsidian");
    letterlijk(bron.slice(vanaf, m.index), m[1]);
    stukken.push({ code: m[3], doen: m[2] === "*" });
    vanaf = m.index + m[0].length;
    trim = m[4];
  }
  letterlijk(bron.slice(vanaf), "");

  let js = 'let tR = "";\n';
  let tot = ""; // de vaste tekst tot hier, met \0 waar een waarde komt
  stukken.forEach((s, i) => {
    if (s.tekst !== undefined) {
      js += `tR += ${JSON.stringify(s.tekst)};\n`;
      tot += s.tekst;
    } else if (s.doen) js += `${s.code}\n`;
    else {
      const inKop = /^---\r?\n/.test(tot) && !/\n---\s*(\n|$)/.test(tot);
      const heelVeld = inKop && /\n[ \t]*(-|[^\s:][^\n:]*:)[ \t]*$/.test(tot) && /^[ \t]*\r?\n/.test(stukken[i + 1]?.tekst ?? "");
      js += `tR += ${heelVeld ? "__veld" : ""}(await (${s.code}\n));\n`;
      tot += "\0";
    }
  });
  return js + "return tR;";
}

// Een waarde die een heel veld in de frontmatter vult. Een titel als "Bellen: Jan" of "[[Jan]] mailen" maakt zonder
// aanhalingstekens alle eigenschappen van de notitie onleesbaar.
function yamlVeld(waarde) {
  const heel = String(waarde ?? "");
  const kaal = heel.trim();
  const alGoed = !kaal || heel.includes("\n") || /^"([^"\\]|\\.)*"$/.test(kaal) || /^'([^']|'')*'$/.test(kaal);
  if (alGoed || !/^[[\]{},&*!|>'"%@`#]|^[-?:](\s|$)|:(\s|$)|\s#/.test(kaal)) return heel;
  return heel.replace(kaal, () => JSON.stringify(kaal));
}
// Na lege antwoorden, alleen in de frontmatter: een persoon of project dat leeg bleef geeft "[[]]", daar hoort niets;
// en een eigenschap uit alsLeeg krijgt die waarde als er niets staat.
function vulKopAan(tekst, alsLeeg) {
  return tekst.replace(/^---\r?\n[\s\S]*?\n---/, (kop) => kop
    .replace(/\n[ \t]*- "\[\[\s*\]\]"[ \t]*(?=\r?\n)/g, "")
    .replace(/(\n[^\s:][^\n:]*:)[ \t]*"\[\[\s*\]\]"[ \t]*(?=\r?\n)/g, "$1")
    .replace(/\n([^\s:][^\n:]*):[ \t]*(?=\r?\n(?![ \t]))/g, (regel, veld) =>
      Object.hasOwn(alsLeeg, veld) ? `\n${veld}: ${alsLeeg[veld]}` : regel));
}
