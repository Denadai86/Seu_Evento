// tests/cnpjLookup.test.mjs
// Testes da tradução das consultas públicas de CNPJ. Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { mapBrasilApi, mapCnpjWs, titleCaseName } from "../src/lib/cnpjLookup.ts";

// Formato real do CNPJ.ws (exemplo alfanumérico de teste da Receita/CNPJ.ws)
const cnpjWs = {
  razao_social: "TESTE ALFANUMERICO",
  estabelecimento: {
    cnpj: "UKPVME1E8HI996",
    nome_fantasia: "TESTE ALFANUMERICO",
    situacao_cadastral: "Ativa",
    cidade: { nome: "Sorocaba" },
    estado: { sigla: "SP" },
  },
};

test("CNPJ.ws: traduz os campos (inclusive CNPJ alfanumérico)", () => {
  assert.deepEqual(mapCnpjWs(cnpjWs), {
    cnpj: "UKPVME1E8HI996",
    legalName: "TESTE ALFANUMERICO",
    tradeName: "TESTE ALFANUMERICO",
    statusText: "Ativa",
    active: true,
    city: "Sorocaba",
    state: "SP",
  });
});

test("situação diferente de 'Ativa' marca como não ativa", () => {
  const r = mapCnpjWs({ ...cnpjWs, estabelecimento: { ...cnpjWs.estabelecimento, situacao_cadastral: "Baixada" } });
  assert.equal(r.active, false);
  assert.equal(r.statusText, "Baixada");
});

test("campos ausentes viram null; sem razão social ou CNPJ não há resultado", () => {
  const r = mapCnpjWs({ razao_social: "X LTDA", estabelecimento: { cnpj: "11222333000181" } });
  assert.equal(r.tradeName, null);
  assert.equal(r.city, null);
  assert.equal(r.state, null);
  assert.equal(r.statusText, "Desconhecida");
  assert.equal(r.active, false);
  assert.equal(mapCnpjWs({ estabelecimento: { cnpj: "1" } }), null);
  assert.equal(mapCnpjWs({ razao_social: "X" }), null);
});

test("BrasilAPI: traduz os campos e aceita 'ATIVA' em maiúsculas", () => {
  const r = mapBrasilApi({
    cnpj: "11222333000181",
    razao_social: "ASSOCIACAO TESTE",
    nome_fantasia: "",
    descricao_situacao_cadastral: "ATIVA",
    municipio: "BAURU",
    uf: "SP",
  });
  assert.equal(r.legalName, "ASSOCIACAO TESTE");
  assert.equal(r.tradeName, null);
  assert.equal(r.active, true);
  assert.equal(r.city, "BAURU");
  assert.equal(r.state, "SP");
});

test("lixo de terceiros nunca estoura erro", () => {
  for (const bad of [null, undefined, "x", 1, [], {}, { razao_social: 5 }]) {
    assert.equal(mapCnpjWs(bad), null, String(bad));
    assert.equal(mapBrasilApi(bad), null, String(bad));
  }
});

test("nome em maiúsculas vira nome legível, mantendo siglas e conectivos", () => {
  assert.equal(titleCaseName("ASSOCIACAO DOS AMIGOS DA PAROQUIA SAO JOSE"), "Associacao dos Amigos da Paroquia Sao Jose");
  assert.equal(titleCaseName("  CASA DO BEM LTDA "), "Casa do Bem LTDA");
  assert.equal(titleCaseName("DE OLHO NO FUTURO"), "De Olho no Futuro");
  assert.equal(titleCaseName(""), "");
});
