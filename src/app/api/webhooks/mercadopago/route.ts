// src/app/api/webhooks/mercadopago/route.ts
//
// Recebe os avisos do Mercado Pago. URL a cadastrar no painel (Webhooks → Configurar notificações):
//     https://acaoleve.dev.br/api/webhooks/mercadopago        (use o domínio raiz, nunca um subdomínio de cliente)
// Variável de ambiente:  MP_WEBHOOK_SECRET  (a "chave secreta" que o painel mostra)
//
// Sequência: 1) confere a assinatura (401 se não conferir)  2) só trata aviso de PAGAMENTO  3) consulta o
// pagamento na API e decide (src/lib/signupPayments.ts). Responde 200 rápido para o que não é com a gente.
// Erro inesperado → 500, e o Mercado Pago tenta de novo (o processamento é idempotente).

import { NextResponse } from "next/server";
import { verifyMpSignature } from "@/lib/mpSignature";
import { processPayment } from "@/lib/signupPayments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const url = new URL(req.url);
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[MP_WEBHOOK] MP_WEBHOOK_SECRET não configurado: recusando tudo.");
    return NextResponse.json({ error: "not_configured" }, { status: 500 });
  }

  const dataIdParam = url.searchParams.get("data.id");

  const check = verifyMpSignature({
    xSignature: req.headers.get("x-signature"),
    xRequestId: req.headers.get("x-request-id"),
    dataId: dataIdParam,
    secret,
  });
  if (!check.ok) {
    console.warn("[MP_WEBHOOK] assinatura recusada:", check.reason);
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let body: { type?: string; data?: { id?: string | number } } = {};
  try {
    body = await req.json();
  } catch {
    // aviso sem corpo JSON: segue só com os parâmetros da URL
  }

  const type = body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  if (type !== "payment") return NextResponse.json({ ignored: type ?? "unknown" }, { status: 200 });

  const paymentId = String(body.data?.id ?? dataIdParam ?? "");
  if (!/^\d{1,20}$/.test(paymentId)) return NextResponse.json({ ignored: "bad_payment_id" }, { status: 200 });

  try {
    const outcome = await processPayment(paymentId);
    console.info("[MP_WEBHOOK]", paymentId, outcome);
    return NextResponse.json({ outcome }, { status: 200 });
  } catch (error) {
    console.error("[MP_WEBHOOK_ERROR]", paymentId, error);
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
