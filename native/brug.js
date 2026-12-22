// De brug tussen de webpagina en de echte app (Swift). De app zet dit script vooraan in de pagina, vóór al het
// andere, met de actuele stand in "begin" (zie WebBestanden.swift). In de webapp bestaat dit bestand niet.
((begin) => {
  const roep = async (naam, gegevens = {}) => {
    try {
      return (await window.webkit.messageHandlers.app.postMessage({ bericht: naam, ...gegevens })) ?? null;
    } catch (fout) {
      throw new Error(String(fout?.message ?? fout));
    }
  };

  // ── Opslag ──
  // app.js en boodschappen.js werken gewoon met localStorage. iOS mag die opslag van een app wissen als het
  // toestel vol raakt; daarom bewaart de app elke "klad.*"-sleutel ook in een eigen bestand. Dat is de baas:
  // bij het laden wordt localStorage daaruit gevuld.
  const VOOR = "klad.";
  const bewaar = (sleutel, waarde) => roep("bewaar", { sleutel, waarde }).catch(() => {}); // de app meldt een fout zelf
  const eigen = Object.keys(localStorage).filter((k) => k.startsWith(VOOR));
  if (Object.keys(begin.opslag).length) {
    for (const k of eigen) if (!(k in begin.opslag)) localStorage.removeItem(k);
    for (const [k, w] of Object.entries(begin.opslag)) localStorage.setItem(k, w);
  } else {
    for (const k of eigen) bewaar(k, localStorage.getItem(k)); // niets leesbaar in de app: nooit wissen, wel aanvullen
  }
  const { setItem, removeItem } = Storage.prototype;
  const telt = (opslag, k) => opslag === localStorage && String(k).startsWith(VOOR);
  Storage.prototype.setItem = function (k, w) {
    setItem.call(this, k, w);
    if (telt(this, k)) bewaar(String(k), String(w));
  };
  Storage.prototype.removeItem = function (k) {
    removeItem.call(this, k);
    if (telt(this, k)) bewaar(String(k), null);
  };

  // Wat app.js gebruikt. "kluis" = naam van de gekozen kluismap, of null.
  window.aantekeningenApp = { kluis: begin.kluis, roep };
})(BEGIN);
