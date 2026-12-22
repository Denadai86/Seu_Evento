// src/lib/document.ts
//
// CPF e CNPJ: normalização e validação dos dígitos verificadores. Funções puras, com testes.
//
// ⚠️ CNPJ ALFANUMÉRICO: desde julho de 2026 a Receita emite CNPJs com LETRAS (14 caracteres: 12 de letras/números
// + 2 dígitos verificadores numéricos). Por isso o documento é sempre TEXTO (nunca número) e o validador aceita os
// dois formatos. Cada caractere vale (código ASCII − 48): "0"–"9" = 0–9 e "A" = 17, "B" = 18… (o cálculo do
// dígito é o mesmo de sempre, só muda o valor das letras).
//
// Validar os dígitos NÃO prova que a empresa existe. Quem confirma isso é a consulta pública (ver /api/cnpj).

export type DocumentKind = "CPF" | "CNPJ";

/** Tira pontuação e espaços e põe em maiúsculas: "12.abc.345/01de-35" → "12ABC34501DE35". */
export function normalizeDocument(raw: unknown): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[.\-/\s]/g, "");
}

const allSame = (s: string) => s.split("").every((c) => c === s[0]);
const charValue = (c: string) => c.charCodeAt(0) - 48;

export function isValidCpf(raw: unknown): boolean {
  const cpf = normalizeDocument(raw);
  if (!/^\d{11}$/.test(cpf) || allSame(cpf)) return false;

  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

const CNPJ_WEIGHTS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_WEIGHTS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function cnpjCheckDigit(chars: string, weights: number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += charValue(chars[i]) * weights[i];
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** CNPJ numérico OU alfanumérico (12 letras/números + 2 dígitos verificadores numéricos). */
export function isValidCnpj(raw: unknown): boolean {
  const cnpj = normalizeDocument(raw);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || allSame(cnpj)) return false;

  const d1 = cnpjCheckDigit(cnpj, CNPJ_WEIGHTS_1);
  const d2 = cnpjCheckDigit(cnpj.slice(0, 12) + d1, CNPJ_WEIGHTS_2);
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

/** Qual documento é (e se é válido). CPF tem 11 caracteres; CNPJ, 14. */
export function checkDocument(raw: unknown): { ok: true; kind: DocumentKind; value: string } | { ok: false; error: string } {
  const value = normalizeDocument(raw);
  if (value.length === 11) {
    return isValidCpf(value) ? { ok: true, kind: "CPF", value } : { ok: false, error: "CPF inválido. Confira os números." };
  }
  if (value.length === 14) {
    return isValidCnpj(value) ? { ok: true, kind: "CNPJ", value } : { ok: false, error: "CNPJ inválido. Confira os caracteres." };
  }
  return { ok: false, error: "Informe um CPF (11 dígitos) ou um CNPJ (14 caracteres)." };
}

/** Máscara para exibir: CPF 000.000.000-00 e CNPJ 00.000.000/0000-00 (funciona com letras). */
export function formatDocument(raw: unknown): string {
  const v = normalizeDocument(raw);
  if (v.length === 11) return `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}`;
  if (v.length === 14) return `${v.slice(0, 2)}.${v.slice(2, 5)}.${v.slice(5, 8)}/${v.slice(8, 12)}-${v.slice(12)}`;
  return v;
}