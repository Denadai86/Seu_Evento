// src/lib/requireTenant.ts
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma"; // Adicione essa importação se não tiver

/** Aviso para quem chama a ação direto: na tela, o cadeado explica antes de chegar aqui. */
const DEMO_LOCKED = "Esta função não está disponível na demonstração.";

export async function requireTenant() {
  return (await loadTenant()).tenantId;
}

async function loadTenant() {
  const session = await auth();
  
  if (!session?.user?.tenantId) {
    throw new Error("Não autorizado. Faça login.");
  }

  // 🔥 VALIDAÇÃO DE CONTRATO ATIVO
  const tenant = await prisma.tenant.findUnique({
    where: { id: session.user.tenantId },
    select: { active: true, expiresAt: true, isDemo: true }
  });

  if (!tenant || !tenant.active) {
    throw new Error("Acesso suspenso pelo Administrador da plataforma.");
  }

  // Se tem data de expiração, e hoje é MAIOR que a data limite
  if (tenant.expiresAt && new Date() > new Date(tenant.expiresAt)) {
    throw new Error("Período de contrato expirado. Contate o suporte.");
  }

  return { tenantId: session.user.tenantId, isDemo: tenant.isDemo };
}

/** Como requireTenant, mas recusa a demonstração pública. */
export async function requireRealTenant() {
  const { tenantId, isDemo } = await loadTenant();
  if (isDemo) throw new Error(DEMO_LOCKED);
  return tenantId;
}

export async function requireStaffForEvent(eventId: string, capability: 'canSell' | 'canOperate' | 'canVerify') {
  const tenantId = await requireTenant();
  const session = await auth();

  // Defesa em profundidade: o evento TEM que ser deste cliente, mesmo que quem chama esqueça de conferir.
  const event = await prisma.event.findFirst({ where: { id: eventId, tenantId }, select: { id: true } });
  if (!event) throw new Error("Evento inválido ou acesso negado.");

  const staff = await prisma.eventStaff.findFirst({
    where: {
      eventId,
      userId: session?.user?.id,
      [capability]: true
    }
  });

  if (!staff) throw new Error(`Sem permissão: ${capability}`);
  return staff;
}

// ─────────────────────────────────────────────────────────────────────────────
// 🛡️ PAPÉIS NO SERVIDOR
// A tela esconder um botão NÃO protege nada: qualquer usuário logado pode chamar a
// server action direto. Por isso a checagem de papel mora aqui, dentro de cada action.
//
//  • ORG_ADMIN (dono do tenant) → passa em tudo que é do próprio tenant
//  • STAFF                     → só com a capacidade marcada em EventStaff
//                                 (canSell / canOperate / canVerify) NAQUELE evento
// ─────────────────────────────────────────────────────────────────────────────

export type EventCapability = "canSell" | "canOperate" | "canVerify";

/**
 * Só o administrador da organização (ORG_ADMIN). Retorna o tenantId.
 * 🔒 A demonstração pública é SEMPRE recusada aqui: toda ação de administrador já nasce trancada nela.
 * O que ela pode fazer (sortear, conferir, bônus) usa requireEventCapability.
 */
export async function requireOrgAdmin(): Promise<string> {
  const tenantId = await requireRealTenant();
  const session = await auth();
  if (session?.user?.role !== "ORG_ADMIN") {
    throw new Error("Sem permissão: apenas o administrador da organização.");
  }
  return tenantId;
}

/** ORG_ADMIN + o evento tem que ser do tenant dele. */
export async function requireEventAdmin(eventId: string) {
  const tenantId = await requireOrgAdmin();
  const event = await prisma.event.findFirst({ where: { id: eventId, tenantId } });
  if (!event) throw new Error("Acesso negado. Evento não encontrado.");
  return { tenantId, event };
}

/**
 * ORG_ADMIN do tenant OU staff do evento com (qualquer uma das) capacidades pedidas.
 * Ex.: requireEventCapability(id, "canOperate")  ou  (id, ["canOperate", "canVerify"])
 */
export async function requireEventCapability(
  eventId: string,
  capability: EventCapability | EventCapability[]
) {
  const tenantId = await requireTenant();
  const session = await auth();

  const event = await prisma.event.findFirst({ where: { id: eventId, tenantId } });
  if (!event) throw new Error("Acesso negado. Evento não encontrado.");

  if (session?.user?.role === "ORG_ADMIN") return { tenantId, event };

  const caps = Array.isArray(capability) ? capability : [capability];
  const staff = await prisma.eventStaff.findFirst({
    where: {
      eventId,
      userId: session?.user?.id,
      OR: caps.map((c) =>
        c === "canSell" ? { canSell: true } : c === "canOperate" ? { canOperate: true } : { canVerify: true }
      ),
    },
    select: { id: true },
  });
  if (!staff) throw new Error(`Sem permissão: ${caps.join(" ou ")}`);

  return { tenantId, event };
}
