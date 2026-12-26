//tests/demo.test.mjs
// Testes da demonstração pública: endereço, telas liberadas, cadeados, passo a passo e cenário. Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { appOrigin, isDemoPathOpen, isDemoSubdomain, newDemoSubdomain } from "../src/lib/demo.ts";
import { DEMO_FEATURES, isDemoFeature, lockForPath } from "../src/lib/demoLocks.ts";
import { guideStep, shortestQuina } from "../src/lib/demoGuide.ts";
import { DEMO_CARDS, DEMO_DRAWN, DEMO_SPONSORS } from "../src/lib/demoSeed.ts";
import { evaluateCard } from "../src/lib/bingoRules.ts";
import { validateSubdomain } from "../src/lib/subdomain.ts";

const cards = DEMO_CARDS.map((matrix, i) => ({ shortId: `C${i}`, matrix }));

test("endereço da demonstração é reconhecido, e nenhum cliente consegue registrar um igual", () => {
  const sub = newDemoSubdomain((max) => Math.floor(Math.random() * (max + 1)));
  assert.equal(isDemoSubdomain(sub), true, sub);
  assert.equal(validateSubdomain(sub).ok, false);
  assert.equal(validateSubdomain("demo-paroquia").ok, false);
  for (const real of ["sjose", "demo", "demo-", "demo-curto", "x-demo-abcdefghij", "", null]) assert.equal(isDemoSubdomain(real), false, String(real));
});

test("telas: abre só o que está na lista, e tela nova nasce trancada", () => {
  for (const p of ["/live", "/projector", "/verify", "/cartela/AB12CD", "/dashboard", "/dashboard/ev1", "/dashboard/ev1/resultados", "/dashboard/ev1/patrocinadores", "/dashboard/ev1/auditoria", "/manual/x"]) assert.equal(isDemoPathOpen(p), true, p);
  for (const p of ["/print", "/imprimir", "/vendas", "/gestao", "/admin", "/dashboard/equipe", "/dashboard/ev1/tesouraria", "/dashboard/ev1/equipe", "/dashboard/ev1/modelo", "/dashboard/ev1/relatorio", "/dashboard/ev1/finance", "/dashboard/ev1/tela-nova", "/livex"]) assert.equal(isDemoPathOpen(p), false, p);
});

test("endereço do site: no computador e no ar (não aceita domínio parecido com localhost)", () => {
  assert.equal(appOrigin("demo-a.localhost:3000", "acaoleve.dev.br"), "http://localhost:3000");
  assert.equal(appOrigin("localhost:3000", "acaoleve.dev.br", "demo-a"), "http://demo-a.localhost:3000");
  assert.equal(appOrigin("demo-a.acaoleve.dev.br", "acaoleve.dev.br"), "https://acaoleve.dev.br");
  assert.equal(appOrigin("localhost.golpe.com", "acaoleve.dev.br", "x"), "https://x.acaoleve.dev.br");
});

test("todo cadeado usado nas telas tem explicação completa", () => {
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(p) && files.push(p); } };
  walk("src/app");
  const used = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/data-demo-lock="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(used.length >= 9, `só ${used.length} marcados`);
  for (const k of used) assert.ok(isDemoFeature(k), `cadeado sem explicação: ${k}`);
  for (const [k, f] of Object.entries(DEMO_FEATURES)) assert.ok(f.title && f.what.length > 30 && f.points.length > 0, k);
  assert.equal(isDemoFeature("toString"), false);
});

test("link para tela trancada acha o cadeado certo", () => {
  assert.equal(lockForPath("/dashboard/ev1/tesouraria"), "tesouraria");
  assert.equal(lockForPath("/dashboard/equipe/"), "equipe");
  assert.equal(lockForPath("/manual/imprimir"), null);
  assert.equal(lockForPath("/live"), null);
});

test("cenário: 10 cartelas válidas, ninguém bateu ainda, e a quina sai rápido", () => {
  assert.equal(DEMO_CARDS.length, 10);
  assert.equal(new Set(DEMO_DRAWN).size, DEMO_DRAWN.length);
  const range = { B: 1, I: 16, N: 31, G: 46, O: 61 };
  for (const c of DEMO_CARDS) {
    for (const [col, min] of Object.entries(range)) {
      assert.equal(new Set(c[col]).size, 5);
      assert.ok(c[col].every((n) => n >= min && n <= min + 14), col);
    }
    assert.equal(evaluateCard(c, DEMO_DRAWN).hasQuina, false);
  }
  const rest = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !DEMO_DRAWN.includes(n));
  const closing = rest.filter((n) => DEMO_CARDS.some((c) => evaluateCard(c, [...DEMO_DRAWN, n]).hasQuina));
  assert.ok(closing.length >= 8 && closing.length <= 14, `${closing.length} números fecham`);
  assert.equal(DEMO_SPONSORS.length, 5);
  for (const s of DEMO_SPONSORS) assert.ok(existsSync(`public${s.logoUrl}`), s.logoUrl);
});

test("passo a passo: do sorteio ao relatório", () => {
  const base = { drawnNumbers: DEMO_DRAWN, bingoConfirmed: false, hasPendingClaim: false, bonus: null, round: { order: 1, drawMode: "DIGITAL" }, cards };
  assert.match(guideStep(base).text, /Sortear Pedra/);
  const { code, missing } = shortestQuina(cards, DEMO_DRAWN);
  const hit = guideStep({ ...base, drawnNumbers: [...DEMO_DRAWN, ...missing] });
  assert.equal(hit.verifyCode, code);
  assert.match(guideStep({ ...base, hasPendingClaim: true }).text, /fila/);
  assert.match(guideStep({ ...base, bingoConfirmed: true }).text, /encerre a rodada/);
  assert.match(guideStep({ ...base, bonus: { pickStatus: null } }).text, /Sortear cartela/);
  const manual = guideStep({ ...base, drawnNumbers: [], round: { order: 2, drawMode: "MANUAL" } });
  assert.match(manual.text, /globo manual: digite \d+, \d+, \d+, \d+ /);
  assert.equal(manual.showReport, true);
  assert.equal(guideStep({ ...base, drawnNumbers: [], round: null }).showReport, true);
});

test("seguir a dica do globo manual fecha mesmo a quina", () => {
  const { missing } = shortestQuina(cards, []);
  assert.equal(missing.length, 4); // passa pelo centro livre
  assert.ok(cards.some((c) => evaluateCard(c.matrix, missing).hasQuina));
});
