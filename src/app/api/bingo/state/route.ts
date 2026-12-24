// src/app/api/bingo/state/route.ts
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { SPONSOR_SELECT, sponsorOrderBy, resolveSponsorSlots } from "@/lib/sponsorRotation";

// 🚨 FORÇA O NEXT.JS A NUNCA CACHEAR ESTA ROTA
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId");

  if (!eventId) {
    return NextResponse.json({ error: "Missing eventId" }, { status: 400 });
  }

  try {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        tenantId: true,
        drawnNumbers: true,
        showBoard: true,
        pendingWinnerCard: true,
        pendingWinnerName: true,
        bingoConfirmed: true,
        sponsorCursor: true,
        // Lista viva (cadastrar patrocinador no meio do evento aparece sem recarregar)
        sponsors: {
          orderBy: sponsorOrderBy(),
          select: SPONSOR_SELECT,
        },
        // Rodada bônus no ar (se houver), com a última cartela sorteada
        bonusDraws: {
          where: { status: "LIVE" },
          take: 1,
          select: {
            id: true,
            prizeName: true,
            cardFilter: true,
            sponsor: { select: SPONSOR_SELECT },
            picks: {
              orderBy: { sequence: "desc" },
              take: 1,
              select: { id: true, cardShortId: true, status: true, winnerName: true, eligibleCount: true },
            },
          },
        },
        // Traz o prêmio atual da rodada ativa (com o patrocinador que o oferece)
        prizes: {
          where: { isCompleted: false },
          orderBy: { order: "asc" },
          take: 1,
          select: {
            id: true,
            name: true,
            type: true,
            prizeName: true,
            order: true,
            drawMode: true,
            sponsor: { select: SPONSOR_SELECT },
          },
        },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const { currentSponsor, nextSponsor } = resolveSponsorSlots(
      event.sponsors,
      event.sponsorCursor,
      event.drawnNumbers.length > 0
    );

    // 🔐 Esta rota é PÚBLICA (o telão não tem login). Quem enxerga o "bastidor" do bingo
    // (código da cartela e nome completo do ganhador pendente) é só a equipe do evento.
    let isStaffView = false;
    const session = await auth();
    if (session?.user?.tenantId && session.user.tenantId === event.tenantId) {
      if (session.user.role === "ORG_ADMIN") {
        isStaffView = true;
      } else {
        const staff = await prisma.eventStaff.findFirst({
          where: {
            eventId,
            userId: session.user.id,
            OR: [{ canOperate: true }, { canVerify: true }],
          },
          select: { id: true },
        });
        isStaffView = !!staff;
      }
    }

    // Fila de avisos da rodada atual. O público só vê os NOMES dos ganhadores, e só depois da decisão.
    const currentPrizeId = event.prizes[0]?.id ?? null;
    const claims =
      currentPrizeId && (isStaffView || event.bingoConfirmed)
        ? await prisma.bingoClaim.findMany({
            where: { eventId, prizeId: currentPrizeId, status: { in: ["PENDING", "WINNER"] } },
            orderBy: [{ closedAtDraw: "asc" }, { createdAt: "asc" }],
            select: { id: true, cardShortId: true, claimantName: true, fiscalName: true, closedAtDraw: true, drawnCount: true, status: true, createdAt: true },
          })
        : [];
    const winners = event.bingoConfirmed ? claims.filter((c) => c.status === "WINNER").map((c) => c.claimantName) : [];

    const live = event.bonusDraws[0];
    const livePick = live?.picks[0];
    // Quem vendeu ajuda o locutor a achar o dono da cartela. Só para a equipe.
    const seller =
      isStaffView && livePick?.status === "PENDING"
        ? await prisma.card.findFirst({
            where: { eventId, shortId: livePick.cardShortId },
            select: { staff: { select: { user: { select: { name: true } } } } },
          })
        : null;
    const bonus = live
      ? {
          id: live.id,
          prizeName: live.prizeName,
          cardFilter: live.cardFilter,
          sponsor: live.sponsor,
          pick: livePick
            ? {
                id: livePick.id,
                card: livePick.cardShortId,
                status: livePick.status,
                winnerName: livePick.winnerName,
                eligibleCount: livePick.eligibleCount,
                ...(isStaffView ? { seller: seller?.staff?.user.name ?? null } : {}),
              }
            : null,
        }
      : null;

    const body: Record<string, unknown> = {
      bonus,
      winners, // vários nomes quando o prêmio é dividido
      drawnNumbers: event.drawnNumbers || [],
      latest: event.drawnNumbers[event.drawnNumbers.length - 1] || null,
      showBoard: event.showBoard,
      bingoConfirmed: event.bingoConfirmed,
      // Público: o nome do ganhador só aparece DEPOIS da confirmação e sem o nome do fiscal.
      pendingWinnerName:
        event.bingoConfirmed && event.pendingWinnerName
          ? event.pendingWinnerName.split(" (Fiscal:")[0].trim()
          : null,
      currentPrize: event.prizes[0] || null,
      sponsors: event.sponsors,
      currentSponsor,
      nextSponsor,
    };

    if (isStaffView) {
      body.pendingWinnerCard = event.pendingWinnerCard;
      body.pendingWinnerName = event.pendingWinnerName;
      body.claims = claims.map((c) => ({
        id: c.id,
        card: c.cardShortId,
        name: c.claimantName,
        fiscal: c.fiscalName,
        closedAtDraw: c.closedAtDraw,
        drawnCount: c.drawnCount,
        status: c.status,
        createdAt: c.createdAt,
      }));
    }

    const response = NextResponse.json(body);

    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");

    return response;
  } catch (error) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
