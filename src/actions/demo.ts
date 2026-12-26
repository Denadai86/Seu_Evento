// src/actions/demo.ts
"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { siteConfig } from "@/config/site";
import { appOrigin, DEMO_MAX_ACTIVE, DEMO_TTL_MS, newDemoSubdomain } from "@/lib/demo";
import { seedDemoEvent } from "@/lib/demoSeed";
import { MAGIC_TOKEN_TTL_MS } from "@/lib/magicToken";
import { isUniqueViolation } from "@/lib/provisionTenant";
import { secureInt } from "@/lib/random";
import { checkLoginRateLimit, getClientIp } from "@/lib/ratelimit";

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

const TX = { timeout: 20_000, maxWait: 10_000 }; // são várias gravações: o padrão (5 s) aperta com o banco "acordando"

/** Apaga demonstrações vencidas (aos poucos). Roda quando alguém começa uma nova: não precisa de tarefa agendada. */
async function sweepExpired(now: Date) {
  const old = await prisma.tenant.findMany({
    where: { isDemo: true, expiresAt: { lt: now } },
    select: { id: true },
    orderBy: { expiresAt: "asc" },
    take: 25,
  });
  if (old.length === 0) return;
  const ids = old.map((t) => t.id);
  await prisma.auditLog.deleteMany({ where: { tenantId: { in: ids } } }); // o log não é apagado em cascata
  await prisma.tenant.deleteMany({ where: { id: { in: ids }, isDemo: true } });
}

/** Cria a demonstração do visitante e devolve o link de entrada (uso único, sem senha). */
export async function startDemo(): Promise<Result<{ url: string }>> {
  try {
    const h = await headers();
    if (!(await checkLoginRateLimit("demo", getClientIp(h)))) {
      return { success: false, error: "Muitas demonstrações abertas nesta rede. Tente de novo em alguns minutos." };
    }

    const now = new Date();
    await sweepExpired(now).catch((e) => console.error("[DEMO_SWEEP_ERROR]", e)); // limpeza nunca impede a visita
    if ((await prisma.tenant.count({ where: { isDemo: true, expiresAt: { gte: now } } })) >= DEMO_MAX_ACTIVE) {
      return { success: false, error: "Tem muita gente testando agora. Tente de novo em alguns minutos." };
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const subdomain = newDemoSubdomain((max) => secureInt(0, max));
      const token = randomBytes(32).toString("hex");
      try {
        await prisma.$transaction(async (tx) => {
          const tenant = await tx.tenant.create({
            data: {
              name: "Comunidade Exemplo",
              subdomain,
              isDemo: true,
              planType: "ANNUAL",
              eventCredits: 0,
              expiresAt: new Date(now.getTime() + DEMO_TTL_MS),
              token,
              tokenExpiresAt: new Date(now.getTime() + MAGIC_TOKEN_TTL_MS),
            },
          });
          await tx.user.create({
            data: { name: "Visitante", role: "ORG_ADMIN", tenantId: tenant.id, manualSeenAt: now },
          });
          await seedDemoEvent(tx, tenant.id);
        }, TX);
        return { success: true, url: `${appOrigin(h.get("host"), siteConfig.rootDomain, subdomain)}/entrar/magico?t=${token}` };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error; // endereço ou código de cartela repetido: tenta com outro
      }
    }
    throw new Error("Não achou endereço livre.");
  } catch (error) {
    console.error("[DEMO_START_ERROR]", error);
    return { success: false, error: "Não foi possível abrir a demonstração agora. Tente de novo em instantes." };
  }
}

/** Volta a demonstração ao começo. O evento mantém o mesmo endereço: o telão já aberto continua valendo. */
export async function restartDemo(): Promise<Result> {
  try {
    const session = await auth();
    const tenantId = session?.user?.tenantId;
    const tenant = tenantId
      ? await prisma.tenant.findFirst({ where: { id: tenantId, isDemo: true, expiresAt: { gt: new Date() } }, select: { id: true } })
      : null;
    if (!tenant) return { success: false, error: "Esta demonstração terminou. Abra outra pelo site." };

    await prisma.$transaction(async (tx) => {
      const event = await tx.event.findFirst({ where: { tenantId: tenant.id }, select: { id: true } });
      await tx.event.deleteMany({ where: { tenantId: tenant.id } });
      await tx.user.deleteMany({ where: { tenantId: tenant.id, role: "STAFF" } });
      await tx.auditLog.deleteMany({ where: { tenantId: tenant.id } });
      await seedDemoEvent(tx, tenant.id, event?.id);
    }, TX);
    return { success: true };
  } catch (error) {
    console.error("[DEMO_RESTART_ERROR]", error);
    return { success: false, error: "Não foi possível recomeçar agora. Tente de novo." };
  }
}
