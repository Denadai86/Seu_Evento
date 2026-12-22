// src/lib/mpSignature.ts
//
// Confere se uma notificação (webhook) veio mesmo do Mercado Pago. Função pura, com testes.
//
// O Mercado Pago manda o cabeçalho  x-signature: "ts=1704908010,v1=<hex>"  e o  x-request-id.
// A assinatura é o HMAC-SHA256 (em hexadecimal, com a "chave secreta" do aplicativo) deste texto:
//
//     id:<data.id>;request-id:<x-request-id>;ts:<ts>;
//
// onde <data.id> é o parâmetro de URL `data.id` (em minúsculas quando for alfanumérico). Se algum dos três
// valores não vier, ele é OMITIDO do texto (com o seu "id:", "request-id:" ou "ts:").
//
// ⚠️ Esta forma de montar o texto segue a documentação pública do Mercado Pago, mas deve ser CONFIRMADA no
// teste real: no painel (Webhooks → Simular notificação) a assinatura tem de passar. Se não passar, a rota
// responde 401 (falha "fechada": nunca aceita o que não confere) e o log mostra o motivo.
//
// Sem janela de tempo de propósito: o Mercado Pago reenvia notificações por horas, e o processamento do
// pagamento é idempotente, então repetir uma notificação válida não causa dano.
// A assinatura é só a 1ª camada: o servidor SEMPRE consulta o pagamento na API do Mercado Pago antes de agir.

import { createHmac, timingSafeEqual } from "node:crypto";

export type SignatureCheck = { ok: true } | { ok: false; reason: string };

/** "ts=123,v1=abc" → { ts, v1 }. Qualquer outra forma devolve null. */
export function parseSignatureHeader(header: string | null | undefined): { ts: string; v1: string } | null {
  if (!header) return null;
  let ts = "";
  let v1 = "";
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === "ts") ts = value;
    else if (key === "v1") v1 = value;
  }
  return ts && v1 ? { ts, v1 } : null;
}

/** O texto que foi assinado. Valores ausentes são omitidos. */
export function buildManifest(input: { dataId?: string | null; requestId?: string | null; ts: string }): string {
  let manifest = "";
  const dataId = input.dataId ?? "";
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (input.requestId) manifest += `request-id:${input.requestId};`;
  manifest += `ts:${input.ts};`;
  return manifest;
}

export function verifyMpSignature(input: {
  xSignature: string | null | undefined;
  xRequestId: string | null | undefined;
  dataId: string | null | undefined;
  secret: string | null | undefined;
}): SignatureCheck {
  if (!input.secret) return { ok: false, reason: "segredo do webhook não configurado" };

  const parsed = parseSignatureHeader(input.xSignature);
  if (!parsed) return { ok: false, reason: "cabeçalho x-signature ausente ou mal formado" };

  const expected = createHmac("sha256", input.secret)
    .update(buildManifest({ dataId: input.dataId, requestId: input.xRequestId, ts: parsed.ts }))
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(parsed.v1.toLowerCase(), "utf8");
  // timingSafeEqual exige o mesmo tamanho; tamanhos diferentes já são assinatura errada.
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "assinatura não confere" };
  return { ok: true };
}
