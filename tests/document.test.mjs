// tests/document.test.mjs
// Testes de CPF e CNPJ (numérico e alfanumérico). Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { checkDocument, formatDocument, isValidCnpj, isValidCpf, normalizeDocument } from "../src/lib/document.ts";

test("normaliza pontuação, espaços e caixa (sem perder as letras do CNPJ novo)", () => {
  assert.equal(normalizeDocument(" 11.222.333/0001-81 "), "11222333000181");
  assert.equal(normalizeDocument("12.abc.345/01de-35"), "12ABC34501DE35");
  assert.equal(normalizeDocument(null), "");
});

test("CNPJ numérico válido (inclusive o da própria Ação Leve, do site.ts)", () => {
  for (const ok of ["11.222.333/0001-81", "37335118000180", "69.924.466/0001-80"]) assert.equal(isValidCnpj(ok), true, ok);
});

test("CNPJ ALFANUMÉRICO (julho/2026): o exemplo da Receita e os de teste dos provedores", () => {
  for (const ok of ["12.ABC.345/01DE-35", "12abc34501de35", "UKPVME1E8HI996", "A1B2C3D4E5F668"]) assert.equal(isValidCnpj(ok), true, ok);
});

test("CNPJ com dígito verificador errado ou formato errado NÃO passa", () => {
  for (const bad of ["11.222.333/0001-82", "12.ABC.345/01DE-36", "12.ABC.345/01DE-3A", "00000000000000", "AAAAAAAAAAAAAA", "1122233300018", "112223330001811", "", null]) {
    assert.equal(isValidCnpj(bad), false, String(bad));
  }
});

test("CPF válido; sequência repetida e dígito errado não passam", () => {
  for (const ok of ["529.982.247-25", "11144477735"]) assert.equal(isValidCpf(ok), true, ok);
  for (const bad of ["111.111.111-11", "00000000000", "529.982.247-26", "5299822472", "529.982.247-2A", ""]) assert.equal(isValidCpf(bad), false, bad);
});

test("checkDocument: reconhece CPF (11) e CNPJ (14) e devolve só os caracteres normalizados", () => {
  assert.deepEqual(checkDocument("529.982.247-25"), { ok: true, kind: "CPF", value: "52998224725" });
  assert.deepEqual(checkDocument("11.222.333/0001-81"), { ok: true, kind: "CNPJ", value: "11222333000181" });
  assert.deepEqual(checkDocument("12.ABC.345/01DE-35"), { ok: true, kind: "CNPJ", value: "12ABC34501DE35" });
});

test("checkDocument: mensagens claras para tamanho e dígito errado", () => {
  assert.match(checkDocument("123").error, /11 dígitos.*14 caracteres/);
  assert.match(checkDocument("529.982.247-26").error, /CPF inválido/);
  assert.match(checkDocument("11.222.333/0001-82").error, /CNPJ inválido/);
});

test("máscara de exibição", () => {
  assert.equal(formatDocument("52998224725"), "529.982.247-25");
  assert.equal(formatDocument("11222333000181"), "11.222.333/0001-81");
  assert.equal(formatDocument("12ABC34501DE35"), "12.ABC.345/01DE-35");
  assert.equal(formatDocument("123"), "123");
});