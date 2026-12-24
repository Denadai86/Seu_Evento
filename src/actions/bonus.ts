// src/actions/bonus.ts
"use server";

import prisma from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { buildAuditData } from "@/lib/audit";
import { bonusPool, cleanText } from "@/lib/bonusRules";
import { isCardType, type CardType } from "@/lib/cardPricing";
import { securePick } from "@/lib/random";
import { requireEventAdmin, requireEventCapability } from "@/lib/requireTenant";

// RODADA BÔNUS. Fluxo: PLANNED → LIVE (no telão) → sorteia → presente (ganhou) ou ausente (sorteia outra) → DONE.
//  • Só entre um bingo e outro (sem pedra na mesa) e um bônus por vez.
//  • Só dá para sortear OUTRA cartela depois de marcar a anterior como ausente, e isso fica na auditoria.
//  • Decisão e registro de auditoria entram na MESMA transação: sem registro, não há decisão.

export type BonusInput = { prizeName: string; sponsorId?: string | null; cardFilter?: CardType | null };

const POOL_SELECT = { shortId: true, type: true, isPaid: true, blocked: true, eventStaffId: true } as const;

const failure = (error: unknown, fallback: string) => {
  // Erro do banco não é mensagem para o locutor.
  const known = error instanceof Error && !("code" in error) && !error.name.startsWith("Prisma");
  if (!known) console.error("[BONUS_ERROR]", error);
  return { success: false as const, error: known ? (error as Error).message : fallback };
};

/** Trava a mesa: a pedra, a troca de rodada e o bônus disputam a MESMA linha, um de cada vez. */
async function lockTable(tx: Prisma.TransactionClient, eventId: string) {
  return tx.event.update({
    where: { id: eventId },
    data: { tableVersion: { increment: 1 } },
    select: { drawnNumbers: true, bingoConfirmed: true },
  });
}

async function requireLiveBonus(tx: Prisma.TransactionClient, eventId: string, bonusId: string) {
  const bonus = await tx.bonusDraw.findFirst({
    where: { id: bonusId, eventId, status: "LIVE" },
    include: { picks: { orderBy: { sequence: "desc" }, take: 1 } },
  });
  if (!bonus) throw new Error("Esta rodada bônus não está mais no ar. Atualize a tela.");
  return { bonus, last: bonus.picks[0] ?? null };
}

async function checkInput(eventId: string, input: BonusInput) {
  const prizeName = cleanText(input?.prizeName, 80);
  if (!prizeName) throw new Error("Informe o prêmio do bônus.");
  const cardFilter = input.cardFilter ?? null;
  if (cardFilter !== null && !isCardType(cardFilter)) throw new Error("Tipo de cartela inválido.");
  const sponsorId = input.sponsorId || null;
  if (sponsorId && !(await prisma.sponsor.findFirst({ where: { id: sponsorId, eventId }, select: { id: true } }))) {
    throw new Error("Patrocinador não encontrado neste evento.");
  }
  return { eventId, prizeName, cardFilter, sponsorId };
}

// ── PAINEL DO ADMINISTRADOR ──────────────────────────────────────────────────

export async function createBonus(eventId: string, input: BonusInput) {
  try {
    await requireEventAdmin(eventId);
    await prisma.bonusDraw.create({ data: await checkInput(eventId, input) });
    revalidatePath("/", "layout");
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível criar a rodada bônus.");
  }
}

export async function deleteBonus(eventId: string, bonusId: string) {
  try {
    await requireEventAdmin(eventId);
    const gone = await prisma.bonusDraw.deleteMany({ where: { id: bonusId, eventId, status: "PLANNED" } });
    if (gone.count !== 1) throw new Error("Só dá para remover um bônus que ainda não começou.");
    revalidatePath("/", "layout");
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível remover a rodada bônus.");
  }
}

// ── MESA DO LOCUTOR ──────────────────────────────────────────────────────────

/** O que a mesa mostra antes de começar: os bônus programados e quantas cartelas concorrem em cada filtro. */
export async function getBonusPlan(eventId: string) {
  await requireEventCapability(eventId, "canOperate");
  const [planned, cards, winners] = await Promise.all([
    prisma.bonusDraw.findMany({
      where: { eventId, status: "PLANNED" },
      orderBy: { createdAt: "asc" },
      select: { id: true, prizeName: true, cardFilter: true, sponsor: { select: { name: true } } },
    }),
    prisma.card.findMany({ where: { eventId }, select: POOL_SELECT }),
    prisma.bonusPick.findMany({ where: { status: "WINNER", bonus: { eventId } }, select: { cardShortId: true } }),
  ]);
  const won = new Set(winners.map((w) => w.cardShortId));
  const count = (filter: CardType | null) => {
    const pool = bonusPool(cards, filter, won);
    return { eligible: pool.eligible.length, unsettled: pool.unsettled };
  };
  return {
    planned: planned.map((b) => ({ id: b.id, prizeName: b.prizeName, cardFilter: b.cardFilter, sponsorName: b.sponsor?.name ?? null })),
    counts: { ALL: count(null), QUINA: count("QUINA"), FULL_HOUSE: count("FULL_HOUSE") },
  };
}

/** Põe o bônus no telão: um já programado (id) ou um encaixado na hora (dados). */
export async function startBonus(eventId: string, target: string | BonusInput) {
  try {
    const { tenantId } = await requireEventCapability(eventId, "canOperate");
    const fresh = typeof target === "string" ? null : await checkInput(eventId, target);

    await prisma.$transaction(async (tx) => {
      const table = await lockTable(tx, eventId);
      if (table.drawnNumbers.length > 0 || table.bingoConfirmed) {
        throw new Error("Há uma rodada em andamento. O bônus entra entre um bingo e outro: encerre a rodada primeiro.");
      }
      if (await tx.bonusDraw.findFirst({ where: { eventId, status: "LIVE" }, select: { id: true } })) {
        throw new Error("Já há uma rodada bônus no ar.");
      }
      let prizeName = fresh?.prizeName;
      if (fresh) {
        await tx.bonusDraw.create({ data: { ...fresh, status: "LIVE" } });
      } else {
        const planned = await tx.bonusDraw.findFirst({ where: { id: target as string, eventId, status: "PLANNED" } });
        if (!planned) throw new Error("Este bônus já foi realizado ou removido.");
        await tx.bonusDraw.update({ where: { id: planned.id }, data: { status: "LIVE" } });
        prizeName = planned.prizeName;
      }
      await tx.auditLog.create({ data: await buildAuditData({ action: "BONUS_STARTED", eventId, tenantId, metadata: { prizeName } }) });
    });
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível começar a rodada bônus.");
  }
}

/** Sorteia UMA cartela. `afterPickId` é a última que o locutor viu: clique repetido não sorteia duas. */
export async function drawBonusCard(eventId: string, bonusId: string, afterPickId: string | null) {
  try {
    const { tenantId } = await requireEventCapability(eventId, "canOperate");
    await prisma.$transaction(async (tx) => {
      await lockTable(tx, eventId);
      const { bonus, last } = await requireLiveBonus(tx, eventId, bonusId);
      if ((last?.id ?? null) !== afterPickId) throw new Error("Uma cartela já foi sorteada. Confira a tela.");
      if (last?.status === "PENDING") throw new Error("Antes de sortear outra, diga se o dono da cartela apareceu.");
      if (last?.status === "WINNER") throw new Error("Este bônus já tem ganhador.");

      const cards = await tx.card.findMany({ where: { eventId }, select: POOL_SELECT });
      // já ganhou algum bônus no evento, ou foi chamada e não apareceu NESTE bônus
      const out = await tx.bonusPick.findMany({
        where: { OR: [{ status: "WINNER", bonus: { eventId } }, { bonusId }] },
        select: { cardShortId: true },
      });
      const { eligible } = bonusPool(cards, bonus.cardFilter, new Set(out.map((p) => p.cardShortId)));
      if (eligible.length === 0) throw new Error("Nenhuma cartela paga para sortear neste bônus.");

      const card = securePick(eligible);
      const sequence = (last?.sequence ?? 0) + 1;
      await tx.bonusPick.create({ data: { bonusId, cardShortId: card, sequence, eligibleCount: eligible.length } });
      await tx.auditLog.create({
        data: await buildAuditData({
          action: "BONUS_CARD_DRAWN",
          eventId,
          tenantId,
          metadata: { prizeName: bonus.prizeName, card, sequence, eligible: eligible.length },
        }),
      });
    });
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível sortear a cartela.");
  }
}

/** O dono apareceu: o nome vai para o telão. Chamar de novo na MESMA cartela só corrige o nome. */
export async function confirmBonusWinner(eventId: string, bonusId: string, pickId: string, name: string) {
  try {
    const { tenantId } = await requireEventCapability(eventId, "canOperate");
    const winnerName = cleanText(name, 60);
    if (!winnerName) throw new Error("Informe o nome do ganhador.");

    await prisma.$transaction(async (tx) => {
      await lockTable(tx, eventId);
      const { bonus, last } = await requireLiveBonus(tx, eventId, bonusId);
      if (!last || last.id !== pickId || last.status === "ABSENT") throw new Error("A cartela da vez mudou. Confira a tela.");

      // A venda pode ter sido desfeita, ou a cartela bloqueada, entre o sorteio e a entrega.
      const card = await tx.card.findFirst({
        where: { eventId, shortId: last.cardShortId },
        select: { isPaid: true, blocked: true },
      });
      if (!card || !card.isPaid || card.blocked) {
        throw new Error(`A cartela ${last.cardShortId} não está mais paga ou foi bloqueada. Marque como ausente e sorteie outra.`);
      }
      await tx.bonusPick.update({ where: { id: last.id }, data: { status: "WINNER", winnerName, decidedAt: new Date() } });
      await tx.auditLog.create({
        data: await buildAuditData({
          action: "BONUS_WINNER",
          eventId,
          tenantId,
          metadata: { prizeName: bonus.prizeName, card: last.cardShortId, name: winnerName, previousName: last.winnerName },
        }),
      });
    });
    revalidatePath("/", "layout");
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível confirmar o ganhador.");
  }
}

/** Ninguém apareceu com a cartela: libera um novo sorteio. */
export async function markBonusAbsent(eventId: string, bonusId: string, pickId: string) {
  try {
    const { tenantId } = await requireEventCapability(eventId, "canOperate");
    await prisma.$transaction(async (tx) => {
      await lockTable(tx, eventId);
      const { bonus, last } = await requireLiveBonus(tx, eventId, bonusId);
      if (!last || last.id !== pickId || last.status !== "PENDING") throw new Error("A cartela da vez mudou. Confira a tela.");
      await tx.bonusPick.update({ where: { id: last.id }, data: { status: "ABSENT", decidedAt: new Date() } });
      await tx.auditLog.create({
        data: await buildAuditData({
          action: "BONUS_ABSENT",
          eventId,
          tenantId,
          metadata: { prizeName: bonus.prizeName, card: last.cardShortId },
        }),
      });
    });
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível marcar como ausente.");
  }
}

/** Tira o bônus do telão. Sem nenhuma cartela sorteada, ele volta para a lista de programados. */
export async function finishBonus(eventId: string, bonusId: string) {
  try {
    const { tenantId } = await requireEventCapability(eventId, "canOperate");
    await prisma.$transaction(async (tx) => {
      await lockTable(tx, eventId);
      const { bonus, last } = await requireLiveBonus(tx, eventId, bonusId);
      if (last?.status === "PENDING") throw new Error("Antes de encerrar, diga se o dono da cartela apareceu.");
      await tx.bonusDraw.update({ where: { id: bonusId }, data: { status: last ? "DONE" : "PLANNED" } });
      await tx.auditLog.create({
        data: await buildAuditData({
          action: "BONUS_FINISHED",
          eventId,
          tenantId,
          metadata: { prizeName: bonus.prizeName, card: last?.status === "WINNER" ? last.cardShortId : null, name: last?.winnerName ?? null, returned: !last },
        }),
      });
    });
    revalidatePath("/", "layout");
    return { success: true as const };
  } catch (error) {
    return failure(error, "Não foi possível encerrar a rodada bônus.");
  }
}
