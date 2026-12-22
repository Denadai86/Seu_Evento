// src/actions/signup.ts
"use server";

import { headers } from "next/headers";
import prisma from "@/lib/prisma";
import { plans } from "@/config/plans";
import { siteConfig } from "@/config/site";
import { checkLoginRateLimit, getClientIp } from "@/lib/ratelimit";
import { validateSignupInput, type SignupErrors } from "@/lib/signupInput";
import { createPreference } from "@/lib/mercadopago";
import { isUniqueViolation } from "@/lib/provisionTenant";

const RESERVATION_MS = 24 * 60 * 60 * 1000; // o endereço fica reservado por 24 h enquanto o pagamento não chega

export type CreateSignupResult =
  | { ok: true; url: string }
  | { ok: false; error?: string; errors?: SignupErrors };

/**
 * Cadastro público: valida, reserva o endereço, cria o pedido PENDENTE e devolve o link do checkout.
 * O cliente (Tenant) só nasce quando o webhook confirmar o pagamento. O VALOR vem de src/config/plans.ts.
 */
export async function createSignupCheckout(raw: unknown): Promise<CreateSignupResult> {
  // 🛡️ Limite por IP (a rota é pública e cria registros e chamadas ao Mercado Pago)
  const ip = getClientIp(await headers());
  if (!(await checkLoginRateLimit("signup", ip))) {
    return { ok: false, error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }

  const parsed = validateSignupInput(raw);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const data = parsed.data;

  const plan = plans.find((p) => p.id === data.planKey);
  if (!plan) return { ok: false, errors: { plan: "Escolha um plano." } };
  const amountCents = Math.round(plan.price * 100);

  const [tenantWithAddress, existingUser] = await Promise.all([
    prisma.tenant.findUnique({ where: { subdomain: data.subdomain }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: data.adminEmail }, select: { id: true } }),
  ]);
  if (tenantWithAddress) return { ok: false, errors: { subdomain: "Este endereço não está disponível. Escolha outro." } };
  if (existingUser) {
    return { ok: false, errors: { adminEmail: "Este e-mail já tem conta. Entre em /entrar para contratar mais eventos." } };
  }

  const now = new Date();
  // Libera os endereços de pedidos que não foram pagos a tempo.
  await prisma.signup.updateMany({
    where: { status: "PENDING_PAYMENT", reservedUntil: { lt: now } },
    data: { status: "EXPIRED", subdomainKey: null },
  });

  const reservedUntil = new Date(now.getTime() + RESERVATION_MS);
  let signupId: string;
  try {
    const signup = await prisma.signup.create({
      data: {
        planType: data.planType,
        amountCents,
        orgName: data.orgName,
        document: data.document,
        phone: data.phone,
        adminName: data.adminName,
        adminEmail: data.adminEmail,
        eventDate: data.eventDate ? new Date(`${data.eventDate}T00:00:00.000Z`) : null,
        acceptedTermsAt: now,
        subdomain: data.subdomain,
        subdomainKey: data.subdomain, // o UNIQUE do banco barra dois pedidos ativos para o mesmo endereço
        reservedUntil,
      },
      select: { id: true },
    });
    signupId = signup.id;
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, errors: { subdomain: "Este endereço está reservado por outra pessoa agora. Escolha outro." } };
    }
    console.error("[SIGNUP_CREATE_ERROR]", error);
    return { ok: false, error: "Não foi possível concluir agora. Tente novamente." };
  }

  try {
    // PUBLIC_BASE_URL: para onde o cliente volta. WEBHOOK_BASE_URL: para onde o Mercado Pago avisa (só em teste, com ngrok).
    const baseUrl = (process.env.PUBLIC_BASE_URL || siteConfig.url).replace(/\/$/, "");
    const notificationBaseUrl = process.env.WEBHOOK_BASE_URL?.replace(/\/$/, "") || undefined;
    const pref = await createPreference({
      signupId,
      planKey: plan.id,
      title: `Seu Evento — ${plan.name}`,
      amountCents,
      payerName: data.adminName,
      payerEmail: data.adminEmail,
      baseUrl,
      notificationBaseUrl,
      expiresAt: reservedUntil,
    });
    await prisma.signup.update({ where: { id: signupId }, data: { mpPreferenceId: pref.id } });
    return { ok: true, url: pref.initPoint };
  } catch (error) {
    console.error("[SIGNUP_CHECKOUT_ERROR]", error);
    // O checkout não abriu: libera o endereço na hora (a pessoa pode tentar de novo).
    await prisma.signup
      .update({ where: { id: signupId }, data: { status: "EXPIRED", subdomainKey: null } })
      .catch(() => {});
    return { ok: false, error: "Não foi possível iniciar o pagamento agora. Tente novamente em instantes." };
  }
}
