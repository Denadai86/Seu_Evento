// src/lib/provisionTenant.ts
//
// Cria o cliente (Tenant) e o administrador (User ORG_ADMIN). É o ÚNICO lugar que sabe como nasce um cliente:
// quem chama é o Onboarding Express (Super Admin) e, no cadastro público, o webhook do Mercado Pago.
//
// Recebe a transação (`tx`) para o chamador juntar tudo no mesmo $transaction (ex.: criar o tenant E marcar
// o pedido como pago, ou nada). NÃO checa duplicidade antes: confia nas restrições únicas do banco
// (subdomain e e-mail) e quem chama trata o erro P2002 (ver `isUniqueViolation`).
//
// `passwordHash` null = conta sem senha ainda (cadastro público: a pessoa define a senha pelo link do e-mail).

import type { Prisma } from "@prisma/client";
import { entitlementsFor, type PlanType } from "./planRules";

export type ProvisionTenantInput = {
  name: string;
  subdomain: string;
  document?: string | null;
  phone?: string | null;
  adminName: string;
  adminEmail: string;
  passwordHash: string | null;
  planType: PlanType;
  /** "YYYY-MM-DD". Só vale para o Evento Único. */
  eventDate?: string | null;
  now?: Date;
};

export async function provisionTenant(tx: Prisma.TransactionClient, input: ProvisionTenantInput) {
  const { expiresAt, eventCredits } = entitlementsFor(input.planType, input.eventDate, input.now);

  const tenant = await tx.tenant.create({
    data: {
      name: input.name.trim(),
      subdomain: input.subdomain.toLowerCase().trim(),
      document: input.document ?? null,
      phone: input.phone ?? null,
      active: true,
      planType: input.planType,
      expiresAt,
      eventCredits,
    },
  });

  const user = await tx.user.create({
    data: {
      name: input.adminName.trim(),
      email: input.adminEmail.toLowerCase().trim(),
      password: input.passwordHash,
      role: "ORG_ADMIN",
      tenantId: tenant.id,
    },
  });

  return { tenant, user };
}

/** O erro é "valor único repetido" (subdomínio ou e-mail já existem)? */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}