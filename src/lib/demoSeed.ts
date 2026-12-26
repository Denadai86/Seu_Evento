// src/lib/demoSeed.ts
//
// O EVENTO DE EXEMPLO da demonstração: 10 cartelas, 5 patrocinadores e prêmios fixos, tudo fictício.
// A 1ª rodada já nasce em andamento. O cenário foi escolhido por simulação: a quina sai em 3 pedras na metade
// das vezes e em até 8 em 90% (começando do zero, com 10 cartelas, levaria umas 26). O teste confere.

import type { Prisma } from "@prisma/client";
import { secureInt } from "./random.ts";

export const DEMO_DRAWN = [50, 7, 74, 32, 71, 10, 39, 16, 25, 15, 6, 3, 40, 20, 61, 47, 14, 23, 31, 17, 36, 11, 69, 4];

export const DEMO_CARDS = [
  { B: [4, 6, 9, 11, 12], I: [16, 17, 20, 27, 28], N: [33, 37, 38, 41, 43], G: [46, 48, 49, 57, 59], O: [61, 62, 63, 64, 66] },
  { B: [1, 3, 8, 11, 14], I: [18, 19, 23, 27, 28], N: [31, 34, 38, 40, 44], G: [46, 50, 55, 58, 59], O: [61, 62, 67, 68, 69] },
  { B: [7, 8, 11, 12, 13], I: [17, 18, 20, 28, 30], N: [32, 35, 39, 40, 45], G: [47, 53, 54, 59, 60], O: [66, 67, 71, 72, 75] },
  { B: [3, 4, 6, 12, 13], I: [16, 18, 20, 21, 25], N: [32, 36, 39, 41, 42], G: [48, 50, 51, 53, 58], O: [66, 67, 68, 74, 75] },
  { B: [3, 4, 9, 10, 12], I: [16, 23, 26, 28, 30], N: [31, 32, 35, 36, 41], G: [46, 47, 51, 55, 58], O: [62, 63, 64, 70, 75] },
  { B: [6, 7, 11, 13, 15], I: [17, 18, 19, 20, 27], N: [31, 34, 35, 36, 40], G: [48, 50, 54, 57, 59], O: [65, 69, 70, 73, 75] },
  { B: [3, 4, 11, 13, 15], I: [17, 20, 22, 24, 27], N: [33, 36, 40, 43, 44], G: [48, 49, 50, 57, 58], O: [64, 65, 69, 70, 72] },
  { B: [1, 2, 7, 8, 10], I: [20, 21, 24, 28, 29], N: [31, 33, 40, 41, 45], G: [48, 49, 50, 53, 55], O: [64, 68, 70, 71, 72] },
  { B: [3, 7, 9, 10, 12], I: [17, 18, 21, 26, 27], N: [32, 38, 39, 41, 44], G: [53, 55, 56, 59, 60], O: [64, 66, 68, 74, 75] },
  { B: [1, 2, 3, 6, 12], I: [18, 21, 22, 23, 28], N: [32, 36, 41, 42, 44], G: [46, 47, 52, 53, 54], O: [61, 62, 64, 70, 72] },
];

export const DEMO_SPONSORS = [
  { name: "Padaria Pão Dourado", logoUrl: "/demo/padaria.svg", contribution: 30000 },
  { name: "Mercado Boa Compra", logoUrl: "/demo/mercado.svg", contribution: 50000 },
  { name: "Farmácia Vida Leve", logoUrl: "/demo/farmacia.svg", contribution: 25000 },
  { name: "Oficina Boa Estrada", logoUrl: "/demo/oficina.svg", contribution: 20000 },
  { name: "Sorveteria Floco", logoUrl: "/demo/sorveteria.svg", contribution: 15000 },
];

const DEMO_VOLUNTEERS = ["Ana (exemplo)", "Carlos (exemplo)"];
const TICKET_PRICE = 1000; // centavos

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[secureInt(0, CODE_CHARS.length - 1)]).join("");

/** Cria o evento de exemplo dentro de um cliente de demonstração. `eventId` mantém o mesmo telão ao recomeçar. */
export async function seedDemoEvent(tx: Prisma.TransactionClient, tenantId: string, eventId?: string) {
  const event = await tx.event.create({
    data: {
      ...(eventId ? { id: eventId } : {}),
      tenantId,
      name: "Festa da Comunidade",
      status: "ACTIVE",
      isActive: true,
      ticketPrice: TICKET_PRICE,
      drawnNumbers: DEMO_DRAWN,
      sponsorCursor: DEMO_DRAWN.length,
    },
  });

  const sponsors: { id: string; name: string }[] = [];
  for (const [order, s] of DEMO_SPONSORS.entries()) {
    sponsors.push(await tx.sponsor.create({ data: { ...s, order, eventId: event.id }, select: { id: true, name: true } }));
  }

  await tx.prize.createMany({
    data: [
      { eventId: event.id, order: 1, prizeName: "1ª rodada", name: "Fritadeira elétrica", type: "QUINA", drawMode: "DIGITAL", sponsorId: sponsors[1].id },
      { eventId: event.id, order: 2, prizeName: "2ª rodada", name: "Bicicleta", type: "QUINA", drawMode: "MANUAL", sponsorId: sponsors[3].id },
      { eventId: event.id, order: 3, prizeName: "3ª rodada", name: "Vale-compras de R$ 300", type: "QUINA", drawMode: "DIGITAL", sponsorId: sponsors[1].id },
    ],
  });
  await tx.bonusDraw.createMany({
    data: [
      { eventId: event.id, prizeName: "Cesta de café da manhã", sponsorId: sponsors[0].id },
      { eventId: event.id, prizeName: "Pote de sorvete de 2 litros", sponsorId: sponsors[4].id },
    ],
  });

  const staff: string[] = [];
  for (const name of DEMO_VOLUNTEERS) {
    const user = await tx.user.create({ data: { name, role: "STAFF", tenantId } }); // sem senha: ninguém entra com ele
    staff.push((await tx.eventStaff.create({ data: { eventId: event.id, userId: user.id, canSell: true } })).id);
  }

  const now = Date.now();
  for (const [i, matrix] of DEMO_CARDS.entries()) {
    const card = await tx.card.create({
      data: {
        shortId: newCode(), matrix, type: "QUINA", isSold: true, isPaid: true, price: TICKET_PRICE,
        eventId: event.id, eventStaffId: staff[i % staff.length],
      },
      select: { id: true },
    });
    await tx.transaction.create({
      data: {
        eventId: event.id, cardId: card.id, eventStaffId: staff[i % staff.length], amount: TICKET_PRICE,
        method: i % 3 === 0 ? "CASH" : "PIX", createdAt: new Date(now - (90 - i * 6) * 60_000),
      },
    });
  }

  // As pedras que já "saíram" contam para o relatório do patrocinador, no mesmo rodízio do sorteio de verdade.
  await tx.sponsorExposure.createMany({
    data: DEMO_DRAWN.map((ballNumber, i) => {
      const sponsor = sponsors[i % sponsors.length];
      return {
        eventId: event.id, sponsorId: sponsor.id, sponsorName: sponsor.name, ballNumber, sequence: i + 1,
        createdAt: new Date(now - (DEMO_DRAWN.length - i) * 25_000),
      };
    }),
  });

  return event;
}
