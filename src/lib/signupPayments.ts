// src/lib/signupPayments.ts
//
// O que acontece quando o Mercado Pago avisa de um pagamento. Chamado pelo webhook.
// REGRAS (todas por segurança do dinheiro e do cliente):
//  • O corpo do aviso não vale nada: o pagamento é SEMPRE consultado na API do Mercado Pago.
//  • Só libera se status = approved, a referência é um pedido nosso e o VALOR e a moeda batem com o plano.
//  • Idempotente: o mesmo aviso (ou o mesmo pagamento) duas vezes nunca cria dois clientes.
//  • Pagamento que não dá para atender (endereço ou e-mail ocupados, valor diferente, pago em duplicidade)
//    NÃO é liberado; vira um registro "SIGNUP_ATTENTION" na auditoria da plataforma para você resolver à mão
//    (normalmente, reembolsar). O webhook responde 200 mesmo assim, para o Mercado Pago não reenviar para sempre.

import type { Signup } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getPayment, type MpPayment } from "@/lib/mercadopago";
import { provisionTenant, isUniqueViolation } from "@/lib/provisionTenant";

export type PaymentOutcome =
  | "payment_not_found"
  | "no_reference"
  | "signup_not_found"
  | "provisioned"
  | "already_processed"
  | "refunded_or_reversed"
  | "needs_attention"
  | `ignored_${string}`;

/** Registro para o SUPER ADMIN (tenantId nulo: não aparece na auditoria de nenhum cliente). */
async function flagAttention(reason: string, signup: Signup, payment: MpPayment) {
  console.error(`[SIGNUP_ATTENTION] ${reason} | pedido ${signup.id} | pagamento ${payment.id}`);
  try {
    await prisma.auditLog.create({
      data: {
        action: "SIGNUP_ATTENTION",
        tenantId: null,
        metadata: { reason, signupId: signup.id, paymentId: String(payment.id), subdomain: signup.subdomain, email: signup.adminEmail },
      },
    });
  } catch (error) {
    console.error("[SIGNUP_ATTENTION_LOG_ERROR]", error);
  }
}

const toDateOnly = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

async function approve(signup: Signup, payment: MpPayment): Promise<PaymentOutcome> {
  if (signup.status === "PAID") {
    if (signup.mpPaymentId && signup.mpPaymentId !== String(payment.id)) {
      await flagAttention("pagamento em duplicidade para um pedido já pago: reembolsar o segundo", signup, payment);
      return "needs_attention";
    }
    return "already_processed";
  }
  if (signup.status === "REFUNDED") return "ignored_refunded_signup";

  const paidCents = Math.round(Number(payment.transaction_amount) * 100);
  if (paidCents !== signup.amountCents || (payment.currency_id ?? "BRL") !== "BRL") {
    await flagAttention(`valor pago (${paidCents}) diferente do plano (${signup.amountCents})`, signup, payment);
    return "needs_attention";
  }

  try {
    return await prisma.$transaction(async (tx): Promise<PaymentOutcome> => {
      // "Pega" o pedido de forma atômica: só um aviso por vez consegue (PENDENTE ou EXPIRADO → PAGO).
      const claimed = await tx.signup.updateMany({
        where: { id: signup.id, status: { in: ["PENDING_PAYMENT", "EXPIRED"] } },
        data: { status: "PAID", paidAt: new Date(), mpPaymentId: String(payment.id), subdomainKey: signup.subdomain },
      });
      if (claimed.count !== 1) return "already_processed";

      // Conta nasce SEM senha: a pessoa define a sua pelo link enviado por e-mail (PASSO 5 do plano).
      const { tenant } = await provisionTenant(tx, {
        name: signup.orgName,
        subdomain: signup.subdomain,
        document: signup.document,
        phone: signup.phone,
        adminName: signup.adminName,
        adminEmail: signup.adminEmail,
        passwordHash: null,
        planType: signup.planType,
        eventDate: toDateOnly(signup.eventDate),
      });

      await tx.signup.update({ where: { id: signup.id }, data: { tenantId: tenant.id } });
      await tx.auditLog.create({
        data: {
          action: "SIGNUP_PAID",
          tenantId: null,
          metadata: { signupId: signup.id, paymentId: String(payment.id), tenantId: tenant.id, subdomain: signup.subdomain, plan: signup.planType },
        },
      });
      return "provisioned";
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // A transação desfez tudo (o pedido continua como estava). Alguém ocupou o endereço ou o e-mail.
      await flagAttention("pago, mas o endereço ou o e-mail já estão em uso: reembolsar ou resolver à mão", signup, payment);
      return "needs_attention";
    }
    throw error; // erro inesperado: o webhook responde 500 e o Mercado Pago tenta de novo
  }
}

/** Reembolso total ou estorno (chargeback): marca o pedido e SUSPENDE o cliente (sem apagar nada). */
async function reverse(signup: Signup, payment: MpPayment): Promise<PaymentOutcome> {
  if (signup.status !== "PAID" || !signup.tenantId) return "ignored_not_paid";
  if (signup.mpPaymentId !== String(payment.id)) return "ignored_other_payment";

  const tenantId = signup.tenantId;
  await prisma.$transaction(async (tx) => {
    await tx.signup.updateMany({ where: { id: signup.id, status: "PAID" }, data: { status: "REFUNDED" } });
    await tx.tenant.update({ where: { id: tenantId }, data: { active: false } });
    await tx.auditLog.create({
      data: {
        action: "SIGNUP_REVERSED",
        tenantId: null,
        metadata: { signupId: signup.id, paymentId: String(payment.id), tenantId, status: payment.status },
      },
    });
  });
  return "refunded_or_reversed";
}

export async function processPayment(paymentId: string): Promise<PaymentOutcome> {
  const payment = await getPayment(paymentId);
  if (!payment) return "payment_not_found";

  const signupId = payment.external_reference;
  if (!signupId) return "no_reference";

  const signup = await prisma.signup.findUnique({ where: { id: signupId } });
  if (!signup) return "signup_not_found";

  if (payment.status === "approved") return approve(signup, payment);
  if (payment.status === "refunded" || payment.status === "charged_back") return reverse(signup, payment);
  return `ignored_${payment.status}`;
}
