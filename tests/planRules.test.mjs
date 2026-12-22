// tests/planRules.test.mjs
// Testes das regras dos planos (créditos, validade, data do evento). Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  entitlementsFor,
  parseDateOnly,
  planTypeFromKey,
  todayInBrasilia,
  validateEventDate,
} from "../src/lib/planRules.ts";

// 10/12/2026 às 12:00 em Brasília (= 15:00 UTC)
const NOW = new Date("2026-12-10T15:00:00.000Z");

test("o id do plano do site vira o tipo do banco; o que for desconhecido vira null", () => {
  assert.equal(planTypeFromKey("single"), "SINGLE_EVENT");
  assert.equal(planTypeFromKey("pack"), "THREE_EVENTS");
  assert.equal(planTypeFromKey("annual"), "ANNUAL");
  for (const bad of ["", "SINGLE_EVENT", "toString", "__proto__", "constructor", null, undefined, 1, {}]) {
    assert.equal(planTypeFromKey(bad), null, String(bad));
  }
});

test("créditos: Evento Único = 1, 3 Eventos = 3, Anual = ilimitado (null)", () => {
  assert.equal(entitlementsFor("SINGLE_EVENT", "2026-12-20", NOW).eventCredits, 1);
  assert.equal(entitlementsFor("THREE_EVENTS", null, NOW).eventCredits, 3);
  assert.equal(entitlementsFor("ANNUAL", null, NOW).eventCredits, null);
});

test("3 Eventos e Anual valem 12 meses a partir da contratação", () => {
  for (const plan of ["THREE_EVENTS", "ANNUAL"]) {
    assert.equal(entitlementsFor(plan, null, NOW).expiresAt.toISOString(), "2027-12-10T15:00:00.000Z", plan);
  }
});

test("Evento Único: acesso até 7 dias DEPOIS do evento, até 23:59:59 de Brasília", () => {
  // evento 20/12 → acesso até 27/12 23:59:59.999 BRT = 28/12 02:59:59.999 UTC
  assert.equal(entitlementsFor("SINGLE_EVENT", "2026-12-20", NOW).expiresAt.toISOString(), "2026-12-28T02:59:59.999Z");
});

test("Evento Único: os 7 dias atravessam o fim do mês e do ano", () => {
  // evento 28/12 → acesso até 04/01/2027 23:59:59 BRT
  assert.equal(entitlementsFor("SINGLE_EVENT", "2026-12-28", NOW).expiresAt.toISOString(), "2027-01-05T02:59:59.999Z");
  // evento 25/02/2028 (ano bissexto) → 03/03/2028
  assert.equal(entitlementsFor("SINGLE_EVENT", "2028-02-25", NOW).expiresAt.toISOString(), "2028-03-04T02:59:59.999Z");
});

test("Evento Único sem data prevista: sem limite de data (como o Onboarding Express sempre aceitou)", () => {
  assert.equal(entitlementsFor("SINGLE_EVENT", null, NOW).expiresAt, null);
  assert.equal(entitlementsFor("SINGLE_EVENT", undefined, NOW).expiresAt, null);
  assert.equal(entitlementsFor("SINGLE_EVENT", "", NOW).expiresAt, null);
});

test("data informada porém inválida dá erro (nunca libera acesso sem prazo por engano)", () => {
  for (const bad of ["20/12/2026", "2026-13-01", "2026-02-30", "amanhã", "2026-1-5"]) {
    assert.throws(() => entitlementsFor("SINGLE_EVENT", bad, NOW), /inválida/, bad);
  }
});

test("a data do evento é ignorada nos planos de 12 meses", () => {
  assert.equal(entitlementsFor("ANNUAL", "2026-12-20", NOW).expiresAt.toISOString(), "2027-12-10T15:00:00.000Z");
});

test("parseDateOnly só aceita AAAA-MM-DD que exista no calendário", () => {
  assert.deepEqual(parseDateOnly("2028-02-29"), { y: 2028, m: 2, d: 29 });
  for (const bad of ["2027-02-29", "2026-04-31", "2026-00-10", "26-12-10", "2026/12/10", "", null, 20261210]) {
    assert.equal(parseDateOnly(bad), null, String(bad));
  }
});

test("'hoje' é o dia de Brasília: 01:00 UTC de 11/12 ainda é 10/12 à noite no Brasil", () => {
  assert.deepEqual(todayInBrasilia(new Date("2026-12-11T01:00:00.000Z")), { y: 2026, m: 12, d: 10 });
  assert.deepEqual(todayInBrasilia(new Date("2026-12-11T03:00:00.000Z")), { y: 2026, m: 12, d: 11 });
});

test("data do evento no cadastro: hoje vale, ontem não, e até ~12 meses à frente", () => {
  assert.equal(validateEventDate("2026-12-10", NOW).ok, true);
  assert.equal(validateEventDate("2026-12-09", NOW).ok, false);
  assert.equal(validateEventDate("2027-12-11", NOW).ok, true);
  assert.equal(validateEventDate("2028-06-01", NOW).ok, false);
  assert.equal(validateEventDate("2062-01-01", NOW).ok, false);
});

test("data do evento: obrigatória e em formato válido, com mensagem útil", () => {
  for (const bad of [undefined, null, "", "10/12/2026", "2026-02-30"]) {
    const r = validateEventDate(bad, NOW);
    assert.equal(r.ok, false, String(bad));
    assert.match(r.error, /data/i);
  }
});