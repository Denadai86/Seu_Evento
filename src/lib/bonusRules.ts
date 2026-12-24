// src/lib/bonusRules.ts
//
// RODADA BÔNUS: entre um bingo e outro, o sistema sorteia UMA CARTELA (não uma pedra). Função pura, com testes.
//
// Concorre: cartela PAGA, não bloqueada e do tipo escolhido (ou todas). Mesma regra do fiscal: sem pagamento, não ganha.
// Fica de fora: quem já ganhou um bônus neste evento e quem foi chamado e não apareceu NESTE bônus.

import { CARD_TYPE_LABEL, cardCanWin, type CardType } from "./cardPricing.ts";

/** Tempo do suspense no telão, até revelar a cartela. A mesa do locutor espera o mesmo tempo. */
export const BONUS_SPIN_MS = 3500;

export type PoolCard = {
  shortId: string;
  type: CardType | null;
  isPaid: boolean;
  blocked: boolean;
  eventStaffId: string | null;
};

/** Quem concorre, e quantas cartelas estão com voluntários SEM acerto (podem estar vendidas, mas não concorrem). */
export function bonusPool(cards: readonly PoolCard[], filter: CardType | null, excluded: ReadonlySet<string> = new Set()) {
  const eligible: string[] = [];
  let unsettled = 0;
  for (const c of cards) {
    if (c.blocked) continue;
    if (filter && !cardCanWin(c.type, filter)) continue; // cartela antiga, sem tipo, concorre nos dois
    if (c.isPaid) {
      if (!excluded.has(c.shortId)) eligible.push(c.shortId);
    } else if (c.eventStaffId) {
      unsettled += 1;
    }
  }
  return { eligible, unsettled };
}

export const bonusFilterLabel = (filter: CardType | null | undefined) =>
  filter ? `Só ${CARD_TYPE_LABEL[filter]}` : "Todas as cartelas";

/** Texto digitado por gente (nome, prêmio): sem caracteres de controle, sem espaço sobrando e com limite. */
export const cleanText = (value: unknown, max: number) =>
  String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
