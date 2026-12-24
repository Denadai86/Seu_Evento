//tests/drawRules.test.mjs
// Testes das regras do sorteio (digital e globo manual). Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { ballLabel, ballLetter, checkTypedBall, claimsBrokenByUndo, isDrawMode } from "../src/lib/drawRules.ts";

test("letra da pedra nas fronteiras de cada coluna", () => {
  const edges = { 1: "B", 15: "B", 16: "I", 30: "I", 31: "N", 45: "N", 46: "G", 60: "G", 61: "O", 75: "O" };
  for (const [n, letter] of Object.entries(edges)) assert.equal(ballLetter(Number(n)), letter, n);
  assert.equal(ballLabel(43), "N 43");
});

test("pedra digitada: aceita de 1 a 75, como número ou texto", () => {
  assert.deepEqual(checkTypedBall(1, []), { ok: true, ball: 1 });
  assert.deepEqual(checkTypedBall("75", []), { ok: true, ball: 75 });
  assert.deepEqual(checkTypedBall(" 07 ", []), { ok: true, ball: 7 });
});

test("pedra digitada: recusa fora da faixa, vazio, decimal, negativo e lixo", () => {
  for (const bad of [0, 76, 99, 100, "", " ", null, undefined, 1.5, "1.5", -3, "-3", "1e1", "0x9", "abc", NaN, [], {}]) {
    assert.equal(checkTypedBall(bad, []).ok, false, String(bad));
  }
});

test("pedra repetida é recusada e diz em que posição ela saiu", () => {
  const r = checkTypedBall(43, [10, 43, 7]);
  assert.equal(r.ok, false);
  assert.match(r.error, /N 43 já saiu \(foi a 2ª\)/);
});

test("desfazer: só cai o aviso que dependia da pedra desfeita (ou sem pedra conhecida)", () => {
  const claims = [{ id: "antes", closedAtDraw: 6 }, { id: "ultima", closedAtDraw: 7 }, { id: "sem", closedAtDraw: null }];
  assert.deepEqual(claimsBrokenByUndo(claims, 6).map((c) => c.id), ["ultima", "sem"]);
  assert.deepEqual(claimsBrokenByUndo([], 6), []);
});

test("modo do sorteio: só DIGITAL ou MANUAL", () => {
  assert.ok(isDrawMode("DIGITAL") && isDrawMode("MANUAL"));
  for (const bad of ["manual", "", null, undefined, 1]) assert.equal(isDrawMode(bad), false);
});
