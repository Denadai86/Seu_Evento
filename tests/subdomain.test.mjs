// tests/subdomain.test.mjs
// Testes do subdomínio do cliente (formato e lista de reservados). Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  RESERVED_SUBDOMAINS,
  normalizeSubdomain,
  suggestSubdomain,
  validateSubdomain,
} from "../src/lib/subdomain.ts";

test("endereços normais passam (inclusive os que já existem hoje)", () => {
  for (const ok of ["sjose", "3eventos", "paroquia-sao-jose", "abc", "festa2026", "a1b"]) {
    const r = validateSubdomain(ok);
    assert.equal(r.ok, true, ok);
    assert.equal(r.value, ok);
  }
});

test("maiúsculas e espaços nas pontas são normalizados", () => {
  assert.deepEqual(validateSubdomain("  SJose  "), { ok: true, value: "sjose" });
  assert.equal(normalizeSubdomain(undefined), "");
});

test("tamanho: 3 a 30 caracteres", () => {
  assert.equal(validateSubdomain("ab").ok, false);
  assert.equal(validateSubdomain("abc").ok, true);
  assert.equal(validateSubdomain("a".repeat(30)).ok, true);
  assert.equal(validateSubdomain("a".repeat(31)).ok, false);
  assert.equal(validateSubdomain("").ok, false);
});

test("formato: sem acento, espaço, ponto, barra, sublinhado; hífen só no meio e nunca duplo", () => {
  for (const bad of ["são-josé", "meu site", "a.b.c", "a/b", "a_b", "-abc", "abc-", "a--b", "xn--abc", "abc!", "évento", "a\nb", "a@b"]) {
    assert.equal(validateSubdomain(bad).ok, false, JSON.stringify(bad));
  }
});

test("valores que não são texto não passam", () => {
  for (const bad of [null, undefined, 123, {}, []]) assert.equal(validateSubdomain(bad).ok, false, String(bad));
});

test("SEGURANÇA: nomes de rotas e de infraestrutura são reservados (admin.acaoleve.dev.br NUNCA pode ser de cliente)", () => {
  for (const name of ["admin", "api", "entrar", "imprimir", "termos", "privacidade", "cadastro", "www", "mail", "app", "checkout", "webhook"]) {
    assert.equal(validateSubdomain(name).ok, false, name);
    assert.equal(validateSubdomain(name.toUpperCase()).ok, false, name.toUpperCase());
  }
});

test("a lista de reservados não tem repetidos nem itens inválidos/maiúsculos", () => {
  assert.equal(new Set(RESERVED_SUBDOMAINS).size, RESERVED_SUBDOMAINS.length);
  for (const r of RESERVED_SUBDOMAINS) assert.equal(r, r.toLowerCase(), r);
});

test("toda rota pública e privada do app está reservada (mudou as rotas? revise de propósito)", () => {
  const routes = ["/", "/entrar", "/guias", "/termos", "/privacidade", "/projector", "/verify", "/cartela", "/dashboard", "/vendas", "/live", "/gestao", "/admin", "/print", "/api", "/imprimir", "/manual"];
  for (const route of routes.filter((r) => r !== "/")) {
    const first = route.split("/")[1];
    assert.ok(RESERVED_SUBDOMAINS.includes(first), `"${first}" precisa estar em RESERVED_SUBDOMAINS`);
  }
});

test("sugestão a partir do nome da entidade", () => {
  assert.equal(suggestSubdomain("Paróquia São José"), "paroquia-sao-jose");
  assert.equal(suggestSubdomain("  APAE — Festa Junina 2026!  "), "apae-festa-junina-2026");
  assert.equal(suggestSubdomain("Ação & Cia"), "acao-cia");
  assert.equal(suggestSubdomain(undefined), "");
});

test("a sugestão respeita o tamanho máximo e não termina em hífen", () => {
  const s = suggestSubdomain("Associação Beneficente dos Amigos da Comunidade Paroquial Santa Rita");
  assert.ok(s.length <= 30, s);
  assert.ok(!s.endsWith("-"), s);
  assert.equal(validateSubdomain(s).ok, true, s);
});