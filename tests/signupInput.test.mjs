// tests/signupInput.test.mjs
// Testes da validação do formulário de cadastro público. Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { validateSignupInput } from "../src/lib/signupInput.ts";

const NOW = new Date("2026-12-10T15:00:00.000Z");

const base = {
  plan: "pack",
  orgName: "  Paróquia   São José ",
  document: "11.222.333/0001-81",
  adminName: "Maria da Silva",
  adminEmail: "  Maria@Exemplo.com.BR ",
  phone: "(14) 99766-5374",
  subdomain: "SJose",
  eventDate: "",
  acceptTerms: true,
};

test("cadastro correto: dados limpos e normalizados", () => {
  const r = validateSignupInput(base, NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, {
    planKey: "pack",
    planType: "THREE_EVENTS",
    orgName: "Paróquia São José",
    document: "11222333000181",
    documentKind: "CNPJ",
    adminName: "Maria da Silva",
    adminEmail: "maria@exemplo.com.br",
    phone: "14997665374",
    subdomain: "sjose",
    eventDate: null,
  });
});

test("aceita CPF e CNPJ alfanumérico", () => {
  assert.equal(validateSignupInput({ ...base, document: "529.982.247-25" }, NOW).data.documentKind, "CPF");
  assert.equal(validateSignupInput({ ...base, document: "12.ABC.345/01DE-35" }, NOW).data.document, "12ABC34501DE35");
});

test("plano: só os três conhecidos; o valor NUNCA vem do formulário", () => {
  for (const bad of ["", "ouro", "SINGLE_EVENT", "__proto__", undefined, 7]) {
    assert.ok(validateSignupInput({ ...base, plan: bad }, NOW).errors.plan, String(bad));
  }
  const r = validateSignupInput({ ...base, amount: 1, price: 0, amountCents: 1 }, NOW);
  assert.equal(r.ok, true);
  assert.equal("amount" in r.data || "price" in r.data || "amountCents" in r.data, false);
});

test("Evento Único exige data prevista válida; nos outros planos a data é ignorada", () => {
  const single = { ...base, plan: "single" };
  assert.ok(validateSignupInput(single, NOW).errors.eventDate);
  assert.ok(validateSignupInput({ ...single, eventDate: "2026-12-09" }, NOW).errors.eventDate);
  const ok = validateSignupInput({ ...single, eventDate: "2026-12-20" }, NOW);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.eventDate, "2026-12-20");
  assert.equal(validateSignupInput({ ...base, plan: "annual", eventDate: "lixo" }, NOW).data.eventDate, null);
});

test("subdomínio reservado ou inválido é recusado", () => {
  for (const bad of ["admin", "API", "www", "a", "são-josé", "meu site"]) {
    assert.ok(validateSignupInput({ ...base, subdomain: bad }, NOW).errors.subdomain, bad);
  }
});

test("documento inválido é recusado com mensagem", () => {
  assert.match(validateSignupInput({ ...base, document: "11.222.333/0001-82" }, NOW).errors.document, /CNPJ inválido/);
  assert.ok(validateSignupInput({ ...base, document: "" }, NOW).errors.document);
});

test("e-mail: formato e tamanho", () => {
  for (const bad of ["", "maria", "maria@", "maria@exemplo", "a b@c.com", `${"a".repeat(250)}@x.com`]) {
    assert.ok(validateSignupInput({ ...base, adminEmail: bad }, NOW).errors.adminEmail, bad);
  }
});

test("WhatsApp: aceita +55 e máscara; recusa curto, longo e sem dígitos", () => {
  assert.equal(validateSignupInput({ ...base, phone: "+55 14 99766-5374" }, NOW).data.phone, "14997665374");
  assert.equal(validateSignupInput({ ...base, phone: "1432221234" }, NOW).data.phone, "1432221234");
  for (const bad of ["", "99766-5374", "123", "abc", "551499766537499"]) {
    assert.ok(validateSignupInput({ ...base, phone: bad }, NOW).errors.phone, bad);
  }
});

test("aceite dos termos é obrigatório e tem de ser exatamente true", () => {
  for (const bad of [false, "true", 1, undefined]) assert.ok(validateSignupInput({ ...base, acceptTerms: bad }, NOW).errors.terms, String(bad));
});

test("nomes: tamanho e caracteres de controle", () => {
  assert.ok(validateSignupInput({ ...base, orgName: "A" }, NOW).errors.orgName);
  assert.ok(validateSignupInput({ ...base, orgName: "x".repeat(121) }, NOW).errors.orgName);
  assert.ok(validateSignupInput({ ...base, adminName: " " }, NOW).errors.adminName);
  assert.equal(validateSignupInput({ ...base, orgName: "Casa\u0000do\nBem" }, NOW).data.orgName, "Casa do Bem");
});

test("entrada que não é objeto não estoura erro", () => {
  for (const bad of [null, undefined, "x", 1, [], true]) assert.equal(validateSignupInput(bad, NOW).ok, false, String(bad));
});

test("vários erros de uma vez (o formulário mostra todos)", () => {
  const r = validateSignupInput({ plan: "x", acceptTerms: false }, NOW);
  assert.equal(r.ok, false);
  for (const f of ["plan", "orgName", "document", "adminName", "adminEmail", "phone", "subdomain", "terms"]) assert.ok(r.errors[f], f);
});
