//tests/bonusRules.test.mjs
// Testes da rodada bônus (sorteio de cartelas entre os bingos). Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { bonusPool, cleanText } from "../src/lib/bonusRules.ts";
import { bonusAsPrizes, buildSponsorReport } from "../src/lib/sponsorReport.ts";

const card = (shortId, o = {}) => ({ shortId, type: "QUINA", isPaid: true, blocked: false, eventStaffId: null, ...o });
const CARDS = [
  card("PAGAQ"),
  card("PAGAF", { type: "FULL_HOUSE" }),
  card("ANTIGA", { type: null }),
  card("BLOQ", { blocked: true }),
  card("NAMAO", { isPaid: false, eventStaffId: "s1" }), // com voluntário, sem acerto
  card("PILHA", { isPaid: false }), // nem saiu da pilha
  card("BLOQMAO", { isPaid: false, blocked: true, eventStaffId: "s1" }),
];

test("só concorre cartela paga e não bloqueada; as com voluntário sem acerto são só contadas", () => {
  assert.deepEqual(bonusPool(CARDS, null), { eligible: ["PAGAQ", "PAGAF", "ANTIGA"], unsettled: 1 });
});

test("filtro por tipo: cartela antiga, sem tipo, concorre nos dois", () => {
  assert.deepEqual(bonusPool(CARDS, "QUINA").eligible, ["PAGAQ", "ANTIGA"]);
  assert.deepEqual(bonusPool(CARDS, "FULL_HOUSE"), { eligible: ["PAGAF", "ANTIGA"], unsettled: 0 });
});

test("quem já ganhou bônus ou ficou ausente não concorre de novo", () => {
  assert.deepEqual(bonusPool(CARDS, null, new Set(["PAGAQ", "ANTIGA"])).eligible, ["PAGAF"]);
});

test("nome digitado: limpa espaços e controle, e limita", () => {
  assert.equal(cleanText("  Maria \n  da   Silva ", 60), "Maria da Silva");
  assert.equal(cleanText("abcdef", 3), "abc");
  assert.equal(cleanText(null, 10), "");
});

test("relatório do patrocinador: bônus entra como prêmio, entregue só se teve ganhador", () => {
  const prizes = bonusAsPrizes([{ sponsorId: "p", prizeName: "Cesta", picks: [{}] }, { sponsorId: "p", prizeName: "Bolo", picks: [] }]);
  const r = buildSponsorReport({ exposures: [], prizes, sponsors: [{ id: "p", name: "Padaria", logoUrl: null, contribution: 0 }] });
  assert.equal(r.rows[0].prizes.length, 2);
  assert.equal(r.rows[0].prizesDelivered, 1);
  assert.match(r.rows[0].prizes[0].prizeName, /Cesta \(rodada bônus\)/);
});
