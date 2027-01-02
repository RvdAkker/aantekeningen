// Draaien: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { enterInLijst } from "../lijsten.js";

// Enter op de plek van "|"; geeft de tekst zoals die daarna in de notitie staat.
function enter(tekst) {
  const regels = tekst.split("\n");
  const n = regels.findIndex((r) => r.includes("|"));
  const [voor, na] = regels[n].split("|");
  const volgende = regels.slice(n + 1);
  const r = enterInLijst(voor, na, volgende);
  if (!r) return null;
  for (const { regel, van, tot, tekst: t } of r.nummers) volgende[regel] = volgende[regel].slice(0, van) + t + volgende[regel].slice(tot);
  return [...regels.slice(0, n), (r.leeg ? "" : voor) + r.erbij + "|" + na, ...volgende].join("\n");
}

test("opsommingsteken en vakje lopen door", () => {
  assert.equal(enter("- a|\n- b"), "- a\n- |\n- b");
  assert.equal(enter("  * [x] a|"), "  * [x] a\n  * [ ] |");
  assert.equal(enter("- a\n- |\n- b"), "- a\n|\n- b");
  assert.equal(enter("gewoon|"), null);
  assert.equal(enter("-| a"), null);
});

test("een nummer ertussen: de rest schuift op", () => {
  assert.equal(enter("1. a|\n2. b\n3. c"), "1. a\n2. |\n3. b\n4. c");
  assert.equal(enter("1. a|b\n2. c"), "1. a\n2. |b\n3. c");
  assert.equal(enter("8) a|\n9) b\n10) c"), "8) a\n9) |\n10) b\n11) c");
});

test("leeg nummer weghalen: de rest schuift terug", () => {
  assert.equal(enter("1. a\n2. |\n3. b\n4. c"), "1. a\n|\n2. b\n3. c");
});

test("alleen dezelfde lijst wordt genummerd", () => {
  assert.equal(enter("1. a|\n   1. sub\n   tekst\n2. b\n\n1. andere lijst"), "1. a\n2. |\n   1. sub\n   tekst\n3. b\n\n1. andere lijst");
  assert.equal(enter("1. a\n  1. x|\n  2. y\n2. b"), "1. a\n  1. x\n  2. |\n  3. y\n2. b");
  assert.equal(enter("1. a|\n- b\n2. c"), "1. a\n2. |\n- b\n2. c");
  assert.equal(enter("1. a|\n2) b"), "1. a\n2. |\n2) b");
});
