// src/actions/prize.ts
"use server";

import prisma from "@/lib/prisma";
import { requireEventAdmin, requireOrgAdmin } from "@/lib/requireTenant";
import { isDrawMode, type DrawMode } from "@/lib/drawRules";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

// 🛡️ Montar rodadas é SÓ do administrador. (Antes bastava estar logado: um voluntário conseguia criar,
// apagar ou reordenar prêmios chamando a action direto.)

const ROUND_IN_PROGRESS =
  "Há uma rodada em andamento. Encerre a rodada (ou zere a mesa) antes de mudar qual é a rodada atual.";

/** Trava a mesa (sobe a versão) e diz qual é a rodada atual e se já saiu pedra. */
async function lockTable(tx: Prisma.TransactionClient, eventId: string) {
  const table = await tx.event.update({
    where: { id: eventId },
    data: { tableVersion: { increment: 1 } },
    select: { drawnNumbers: true },
  });
  return { started: table.drawnNumbers.length > 0, currentId: await currentRoundId(tx, eventId) };
}

async function currentRoundId(tx: Prisma.TransactionClient, eventId: string) {
  const round = await tx.prize.findFirst({
    where: { eventId, isCompleted: false },
    orderBy: { order: "asc" },
    select: { id: true },
  });
  return round?.id ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// CRIAR PRÊMIO / RODADA
// ─────────────────────────────────────────────────────────────────────────────
export async function createPrize(
  eventId: string,
  name: string,
  type: "QUINA" | "FULL_HOUSE",
  prizeName: string,
  order: number,
  sponsorId?: string | null,
  drawMode: DrawMode = "DIGITAL"
) {
  await requireEventAdmin(eventId);
  if (!isDrawMode(drawMode)) throw new Error("Modo de sorteio inválido.");

  await prisma.prize.create({
    data: {
      eventId,
      name: name.trim(),
      type,
      prizeName: prizeName.trim(),
      order,
      sponsorId: sponsorId || null,
      drawMode,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// REORDENAR PRÊMIOS EM LOTE (drag-and-drop)
// ─────────────────────────────────────────────────────────────────────────────
export async function updatePrizeOrders(orderedIds: string[]) {
  const tenantId = await requireOrgAdmin();
  if (!orderedIds.length) return { success: true as const };

  // Valida que TODOS os prêmios passados pertencem a eventos deste tenant
  const prizes = await prisma.prize.findMany({
    where: { id: { in: orderedIds }, event: { tenantId } },
    select: { id: true, eventId: true },
  });

  const eventId = prizes[0]?.eventId;
  if (prizes.length !== orderedIds.length || prizes.some((p) => p.eventId !== eventId)) {
    throw new Error("Violação de segurança: prêmios de outro tenant ou de outro evento.");
  }

  const allowed = await prisma.$transaction(async (tx) => {
    const { started, currentId } = await lockTable(tx, eventId);
    // Com pedra na mesa, a rodada atual tem que continuar sendo a mesma (as pedras são dela).
    // orderedIds traz TODAS as rodadas: a atual passa a ser a primeira ainda aberta.
    if (started) {
      const open = await tx.prize.findMany({ where: { eventId, isCompleted: false }, select: { id: true } });
      const firstOpen = orderedIds.find((id) => open.some((o) => o.id === id)) ?? null;
      if (firstOpen !== currentId) return false;
    }
    for (const [index, id] of orderedIds.entries()) {
      await tx.prize.update({ where: { id }, data: { order: index + 1 } });
    }
    return true;
  });
  if (!allowed) return { success: false as const, error: ROUND_IN_PROGRESS };

  revalidatePath("/", "layout");
  return { success: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// EXCLUIR PRÊMIO
// ─────────────────────────────────────────────────────────────────────────────
export async function deletePrize(prizeId: string) {
  const tenantId = await requireOrgAdmin();

  // Valida posse antes de deletar
  const prize = await prisma.prize.findFirst({
    where: { id: prizeId, event: { tenantId } },
    select: { id: true, eventId: true },
  });
  if (!prize) throw new Error("Prêmio não encontrado ou acesso negado.");

  const allowed = await prisma.$transaction(async (tx) => {
    const { started, currentId } = await lockTable(tx, prize.eventId);
    if (started && currentId === prize.id) return false; // as pedras passariam para o próximo prêmio
    await tx.prize.delete({ where: { id: prize.id } });
    return true;
  });
  if (!allowed) return { success: false as const, error: ROUND_IN_PROGRESS };

  revalidatePath("/", "layout");
  return { success: true as const };
}

// ─────────────────────────────────────────────────────────────────────────────
// MODO DO SORTEIO DA RODADA (digital ou globo manual)
// ─────────────────────────────────────────────────────────────────────────────
export async function updatePrizeDrawMode(prizeId: string, drawMode: DrawMode) {
  const tenantId = await requireOrgAdmin();
  if (!isDrawMode(drawMode)) return { success: false as const, error: "Modo de sorteio inválido." };

  const prize = await prisma.prize.findFirst({
    where: { id: prizeId, event: { tenantId } },
    select: { id: true, eventId: true },
  });
  if (!prize) return { success: false as const, error: "Rodada não encontrada." };

  const error = await prisma.$transaction(async (tx) => {
    const { started, currentId } = await lockTable(tx, prize.eventId);
    if (started && currentId === prize.id) return "A rodada já começou: o modo do sorteio travou na primeira pedra.";
    const changed = await tx.prize.updateMany({ where: { id: prize.id, isCompleted: false }, data: { drawMode } });
    return changed.count === 1 ? null : "Esta rodada já foi encerrada.";
  });
  if (error) return { success: false as const, error };

  revalidatePath("/", "layout");
  return { success: true as const };
}
