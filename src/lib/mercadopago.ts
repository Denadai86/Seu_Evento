// src/lib/mercadopago.ts
//
// Conversa com a API do Mercado Pago (só no servidor: usa o Access Token secreto).
// Variável de ambiente:  MP_ACCESS_TOKEN  (teste agora; produção só no dia de vender).
// Nunca devolva ao navegador o corpo de erro do Mercado Pago: ele vai para o log, e o cliente vê uma frase genérica.

const API = "https://api.mercadopago.com";

function accessToken(): string {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new Error("MP_ACCESS_TOKEN não configurado.");
  return token;
}

/** Data no formato que o Mercado Pago pede, no fuso de Brasília: 2026-12-10T12:00:00.000-03:00 */
export function formatMpDate(date: Date): string {
  const brt = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  return brt.toISOString().replace("Z", "-03:00");
}

export type CreatePreferenceInput = {
  signupId: string;
  planKey: string;
  title: string;
  amountCents: number;
  payerName: string;
  payerEmail: string;
  baseUrl: string; // para onde o CLIENTE volta depois de pagar (https://acaoleve.dev.br; em teste, http://localhost:3000)
  notificationBaseUrl?: string; // para onde o MERCADO PAGO manda o aviso (webhook). Em teste, o endereço do túnel (ngrok). Padrão: baseUrl
  expiresAt: Date;
};

/**
 * Cria o checkout (Checkout Pro). `external_reference` = id do pedido: é como o webhook acha o pedido de volta.
 * Boleto fica de fora (compensa em dias e perderia a reserva do endereço); ficam Pix e cartão.
 */
export async function createPreference(input: CreatePreferenceInput): Promise<{ id: string; initPoint: string }> {
  const back = `${input.baseUrl}/cadastro/obrigado?ref=${encodeURIComponent(input.signupId)}`;

  const res = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken()}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": input.signupId,
    },
    body: JSON.stringify({
      items: [
        {
          id: input.planKey,
          title: input.title,
          quantity: 1,
          currency_id: "BRL",
          unit_price: input.amountCents / 100,
        },
      ],
      payer: { name: input.payerName, email: input.payerEmail },
      external_reference: input.signupId,
      notification_url: `${input.notificationBaseUrl ?? input.baseUrl}/api/webhooks/mercadopago`,
      back_urls: { success: back, pending: back, failure: back },
      // O retorno automático só vale com endereço https (em teste local o cliente clica em "Voltar ao site").
      ...(input.baseUrl.startsWith("https://") ? { auto_return: "approved" } : {}),
      statement_descriptor: "SEUEVENTO",
      expires: true,
      expiration_date_from: formatMpDate(new Date()),
      expiration_date_to: formatMpDate(input.expiresAt),
      payment_methods: { excluded_payment_types: [{ id: "ticket" }] },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    console.error("[MP_PREFERENCE_ERROR]", res.status, await res.text().catch(() => ""));
    throw new Error("Não foi possível iniciar o pagamento.");
  }

  const json = (await res.json()) as { id?: string; init_point?: string };
  if (!json.id || !json.init_point) {
    console.error("[MP_PREFERENCE_ERROR] resposta sem id/init_point");
    throw new Error("Não foi possível iniciar o pagamento.");
  }
  return { id: json.id, initPoint: json.init_point };
}

export type MpPayment = {
  id: number;
  status: string;
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount: number;
  currency_id?: string;
};

/** Consulta o pagamento no Mercado Pago (a fonte da verdade; o corpo do webhook NUNCA é usado para decidir). */
export async function getPayment(paymentId: string): Promise<MpPayment | null> {
  // O id vai na URL: só dígitos (nada de "../" ou "?" vindo de fora).
  if (!/^\d{1,20}$/.test(paymentId)) return null;

  const res = await fetch(`${API}/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${accessToken()}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    console.error("[MP_GET_PAYMENT_ERROR]", res.status, await res.text().catch(() => ""));
    throw new Error(`Mercado Pago respondeu ${res.status}`);
  }
  return (await res.json()) as MpPayment;
}
