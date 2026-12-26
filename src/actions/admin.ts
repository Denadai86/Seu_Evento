// src/actions/admin.ts
"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";
import { MAGIC_TOKEN_TTL_MS } from "@/lib/magicToken";
import { provisionTenant, isUniqueViolation } from "@/lib/provisionTenant";
import { validateSubdomain } from "@/lib/subdomain";

// ─────────────────────────────────────────────────────────────────────────────
// 🔐 GUARD: Apenas Super Admin passa
// O throw aqui é esperado, pois é uma barreira de segurança bruta (retorna 500/403).
// ─────────────────────────────────────────────────────────────────────────────
async function requireGodMode() {
  const session = await auth();
  if (session?.user?.role !== "SUPER_ADMIN") {
    throw new Error("Acesso restrito ao Super Admin.");
  }
  return session;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. ESTATÍSTICAS GLOBAIS
// ─────────────────────────────────────────────────────────────────────────────
export async function getGodModeStats() {
  await requireGodMode();

  const [tenantsCount, eventsCount, cardsCount, sponsorsCount, usersByRole, gmvData] =
    await Promise.all([
      prisma.tenant.count({ where: { isDemo: false } }),
      prisma.event.count({ where: { tenant: { isDemo: false } } }),
      prisma.card.count({ where: { event: { tenant: { isDemo: false } } } }),
      prisma.sponsor.count({ where: { event: { tenant: { isDemo: false } } } }),
      prisma.user.groupBy({ by: ["role"], where: { OR: [{ tenantId: null }, { tenant: { isDemo: false } }] }, _count: { _all: true } }),
      prisma.transaction.aggregate({ where: { event: { tenant: { isDemo: false } } }, _sum: { amount: true } }),
    ]);

  const getRoleCount = (roleName: string) =>
    usersByRole.find((r) => r.role === roleName)?._count._all || 0;

  return {
    totalGMV: gmvData._sum?.amount || 0,
    tenants: tenantsCount,
    events: eventsCount,
    cards: cardsCount,
    sponsors: sponsorsCount,
    roles: {
      orgAdmins: getRoleCount("ORG_ADMIN"),
      operators: getRoleCount("OPERATOR"),
      verifiers: getRoleCount("VERIFIER"),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. LISTAGEM DE CLIENTES
// ─────────────────────────────────────────────────────────────────────────────
export async function getTenantsList() {
  await requireGodMode();
  return prisma.tenant.findMany({
    where: { isDemo: false }, // visitantes da demonstração não são clientes
    include: {
      _count: { select: { events: true, users: true } },
      users: {
        where: { role: "ORG_ADMIN" },
        select: { name: true, email: true },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. ONBOARDING EXPRESS (Atualizado com Documento, Telefone e Graceful Error)
// ─────────────────────────────────────────────────────────────────────────────
export async function createTenantExpress(data: {
  name: string;
  subdomain: string;
  document?: string;
  phone?: string;
  adminName: string;
  adminEmail: string;
  adminPass: string;
  planType: "SINGLE_EVENT" | "THREE_EVENTS" | "ANNUAL";
  eventDate?: string; // "AAAA-MM-DD" (campo de data do navegador)
}) {
  try {
    await requireGodMode();

    // Mesmas regras do cadastro público: formato válido e nada de nomes reservados (admin, api, www…).
    const sub = validateSubdomain(data.subdomain);
    if (!sub.ok) return { success: false, error: sub.error };

    const adminEmail = data.adminEmail.toLowerCase().trim();

    const [existingSubdomain, existingEmail] = await Promise.all([
      prisma.tenant.findUnique({ where: { subdomain: sub.value } }),
      prisma.user.findUnique({ where: { email: adminEmail } }),
    ]);

    // 🔥 Graceful Error Handling: Retorna o erro limpo pro UI
    if (existingSubdomain) return { success: false, error: "Subdomínio já está em uso." };
    if (existingEmail) return { success: false, error: "E-mail já cadastrado na plataforma." };

    const hashedPassword = await hash(data.adminPass, 12);

    // Transação: Garante que Tenant e User sejam criados juntos.
    // Créditos e validade vêm de src/lib/planRules.ts (a mesma regra do cadastro público).
    await prisma.$transaction(async (tx) => {
      await provisionTenant(tx, {
        name: data.name,
        subdomain: sub.value,
        document: data.document,
        phone: data.phone,
        adminName: data.adminName,
        adminEmail,
        passwordHash: hashedPassword,
        planType: data.planType,
        eventDate: data.eventDate,
      });
    });

    revalidatePath("/admin");
    return { success: true };
  } catch (error: any) {
    console.error("[CREATE_TENANT_ERROR]", error);
    // Dois cliques ao mesmo tempo: o banco barra o segundo (restrição única) e a mensagem fica limpa.
    if (isUniqueViolation(error)) return { success: false, error: "Subdomínio ou e-mail já cadastrados." };
    return { success: false, error: error.message || "Erro interno ao provisionar o cliente." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3.1 CRÉDITOS DE EVENTO (renovação / ampliação de plano)
// ─────────────────────────────────────────────────────────────────────────────
export async function addEventCredits(tenantId: string, amount: number) {
  try {
    await requireGodMode();
    if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
      return { success: false, error: "Quantidade inválida." };
    }

    // Só tenants com limite (eventCredits != null). Plano ilimitado não tem o que somar.
    const updated = await prisma.tenant.updateMany({
      where: { id: tenantId, eventCredits: { not: null } },
      data: { eventCredits: { increment: amount } },
    });
    if (updated.count === 0) return { success: false, error: "Este cliente tem eventos ilimitados." };

    revalidatePath("/admin");
    return { success: true };
  } catch (error: any) {
    console.error("[ADD_CREDITS_ERROR]", error);
    return { success: false, error: error.message || "Erro ao adicionar eventos." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. SUSPENSÃO DE TENANT (Soft Delete)
// ─────────────────────────────────────────────────────────────────────────────
export async function toggleTenantSuspension(tenantId: string, currentStatus: boolean) {
  try {
    await requireGodMode();

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: { active: !currentStatus },
    });

    revalidatePath("/admin");
    return { success: true, newStatus: updated.active };
  } catch (error) {
    return { success: false, error: "Falha ao alterar status do cliente." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. RESET DE SENHA — Qualquer usuário da plataforma
// ─────────────────────────────────────────────────────────────────────────────
export async function resetUserPassword(userId: string) {
  try {
    await requireGodMode();

    const newTemporaryPassword = randomBytes(4).toString("hex") + "!";
    const hashedPassword = await hash(newTemporaryPassword, 12);

    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { success: true, temporaryPassword: newTemporaryPassword };
  } catch (error) {
    return { success: false, error: "Erro ao resetar a senha deste usuário." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. RESET DE SENHA DO ADMIN DE UM TENANT ESPECÍFICO
// ─────────────────────────────────────────────────────────────────────────────
export async function resetTenantAdminPassword(tenantId: string) {
  try {
    await requireGodMode();

    const adminUser = await prisma.user.findFirst({
      where: { tenantId, role: "ORG_ADMIN" },
    });

    if (!adminUser) {
      return { success: false, error: "Administrador principal não encontrado." };
    }

    const newPassword = randomBytes(4).toString("hex") + "!";
    const hashedPassword = await hash(newPassword, 12);

    await prisma.user.update({
      where: { id: adminUser.id },
      data: { password: hashedPassword },
    });

    return { success: true, email: adminUser.email, newPassword };
  } catch (error) {
    return { success: false, error: "Falha catastrófica ao redefinir a senha do admin." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. TOKEN DE ACESSO REMOTO (Impersonation — uso único)
// ─────────────────────────────────────────────────────────────────────────────
export async function getImpersonationToken(tenantId: string) {
  try {
    await requireGodMode();

    // 64 caracteres hex — criptograficamente seguro
    const magicToken = randomBytes(32).toString("hex");

    const tenant = await prisma.tenant.update({
      where: { id: tenantId },
      data: { token: magicToken, tokenExpiresAt: new Date(Date.now() + MAGIC_TOKEN_TTL_MS) },
    });

    return { success: true, token: magicToken, subdomain: tenant.subdomain };
  } catch (error) {
    return { success: false, error: "Erro ao gerar chave de acesso remoto." };
  }
}

// Adicionar ao final de src/actions/admin.ts

// ─────────────────────────────────────────────────────────────────────────────
// 8. ALTERAR A PRÓPRIA SENHA DO SUPER ADMIN LOGADO
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSelfPassword(newPassword: string) {
  try {
    const session = await requireGodMode();
    const userId = session.user?.id; // Puxa o ID do admin que disparou a ação

    if (!userId) {
      return { success: false, error: "Sessão expirada ou inválida." };
    }

    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: "A senha deve conter pelo menos 6 caracteres." };
    }

    const hashedPassword = await hash(newPassword, 12);

    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { success: true };
  } catch (error: any) {
    console.error("[UPDATE_SELF_PASSWORD_ERROR]", error);
    return { success: false, error: error.message || "Erro interno ao atualizar senha." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. CRIAR UM NOVO SUPER ADMIN GLOBAL (CO-ADMINISTRADOR)
// ─────────────────────────────────────────────────────────────────────────────
export async function createNewSuperAdmin(data: { name: string; email: string; pass: string }) {
  try {
    await requireGodMode();

    if (!data.name || !data.email || !data.pass) {
      return { success: false, error: "Todos os campos são obrigatórios." };
    }

    // Validação de e-mail duplicado
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase().trim() },
    });

    if (existingUser) {
      return { success: false, error: "Este e-mail já está sendo utilizado na plataforma." };
    }

    const hashedPassword = await hash(data.pass, 12);

    // 🔥 Padrão Sênior: Super Admin nasce com tenantId: null porque ele governa acima de qualquer inquilino!
    await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase().trim(),
        password: hashedPassword,
        role: "SUPER_ADMIN",
        tenantId: null, 
      },
    });

    revalidatePath("/admin");
    return { success: true };
  } catch (error: any) {
    console.error("[CREATE_SUPER_ADMIN_ERROR]", error);
    return { success: false, error: error.message || "Erro ao criar novo administrador." };
  }
}
