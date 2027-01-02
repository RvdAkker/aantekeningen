// Opsommingen en genummerde lijsten in de notitie, zonder scherm (geen DOM), zodat het los te testen is (tests/lijsten.test.mjs).

// "- ", "* ", "+ ", "• ", "1. " of "1) ", eventueel ingesprongen en met "[ ] " erachter.
const LIJSTREGEL = /^(\s*)(?:([-*+•])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?(.*)$/;

// Enter op een regel: "voor" en "na" = de tekst links en rechts van de cursor, "volgende" = de regels eronder.
// Geeft { leeg, erbij, nummers }, of null als dit geen lijst is:
//   leeg     het item was leeg: het teken moet weg en de lijst stopt
//   erbij    wat er op de cursorplek bij komt (regeleinde en het volgende teken)
//   nummers  [{ regel, van, tot, tekst }]: nummers in "volgende" die veranderen
export function enterInLijst(voor, na, volgende) {
  const m = LIJSTREGEL.exec(voor);
  if (!m) return null;
  const [, inspring, teken, cijfers, scheiding, spatie, vakje, rest] = m;
  const leeg = !rest.trim() && !na.trim();
  const nummer = Number(cijfers);
  return {
    leeg,
    erbij: leeg ? "" : `\n${inspring}${teken || `${nummer + 1}${scheiding}`}${spatie}${vakje ? "[ ] " : ""}`,
    nummers: teken ? [] : hernummer(volgende, inspring, scheiding, leeg ? nummer : nummer + 2),
  };
}

// De rest van dezelfde lijst doornummeren vanaf "nummer". Dieper ingesprongen regels horen bij een item en blijven staan;
// een lege regel, gewone tekst of een ander soort lijst is het einde.
function hernummer(regels, inspring, scheiding, nummer) {
  const uit = [];
  let i = -1;
  for (const regel of regels) {
    i++;
    if (!regel.trim()) break;
    if (/^\s*/.exec(regel)[0].length > inspring.length) continue;
    const m = LIJSTREGEL.exec(regel);
    if (!m || m[1] !== inspring || m[4] !== scheiding) break;
    if (m[3] !== String(nummer)) uit.push({ regel: i, van: inspring.length, tot: inspring.length + m[3].length, tekst: String(nummer) });
    nummer++;
  }
  return uit;
}
