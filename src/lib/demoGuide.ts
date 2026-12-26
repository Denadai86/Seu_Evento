// src/lib/demoGuide.ts
//
// PASSO A PASSO DA DEMONSTRAÇÃO: olha o estado da mesa e diz o que o visitante faz agora. Função pura, com testes.

import { evaluateCard, type BingoMatrix } from "./bingoRules.ts";

export type GuideState = {
  drawnNumbers: number[];
  bingoConfirmed: boolean;
  hasPendingClaim: boolean;
  bonus: { pickStatus: "PENDING" | "WINNER" | "ABSENT" | null } | null;
  round: { order: number; drawMode: "DIGITAL" | "MANUAL" } | null;
  cards: { shortId: string; matrix: BingoMatrix }[];
};

export type GuideStep = { text: string; verifyCode?: string; showReport?: boolean };

const COLS = ["B", "I", "N", "G", "O"] as const;

/** As linhas da cartela (5 linhas, 5 colunas, 2 diagonais), sem o centro livre. */
function lines(m: BingoMatrix): number[][] {
  const at = (c: number, r: number) => (c === 2 && r === 2 ? null : m[COLS[c]][r]);
  const five = [0, 1, 2, 3, 4];
  const all = [
    ...five.map((r) => five.map((c) => at(c, r))),
    ...five.map((c) => five.map((r) => at(c, r))),
    five.map((i) => at(i, i)),
    five.map((i) => at(i, 4 - i)),
  ];
  return all.map((l) => l.filter((n): n is number => n !== null));
}

/** O caminho mais curto até uma quina: quais números faltam, e em qual cartela. */
export function shortestQuina(cards: GuideState["cards"], drawn: number[]): { code: string; missing: number[] } | null {
  let best: { code: string; missing: number[] } | null = null;
  for (const card of cards) {
    for (const line of lines(card.matrix)) {
      const missing = line.filter((n) => !drawn.includes(n));
      if (!best || missing.length < best.missing.length) best = { code: card.shortId, missing };
    }
  }
  return best;
}

export function guideStep(s: GuideState): GuideStep {
  if (s.bonus) {
    if (s.bonus.pickStatus === null || s.bonus.pickStatus === "ABSENT") return { text: "Rodada bônus no ar: toque em Sortear cartela e acompanhe o suspense no telão." };
    if (s.bonus.pickStatus === "PENDING") return { text: "Escreva um nome e confirme o ganhador, ou marque Ausente para sortear outra cartela." };
    return { text: "Temos um ganhador! Toque em Encerrar bônus para seguir." };
  }
  if (s.bingoConfirmed) return { text: "A festa está no telão! Quando quiser, encerre a rodada e siga para o próximo prêmio." };
  if (s.hasPendingClaim) return { text: "O fiscal avisou o bingo. Escolha o ganhador na fila abaixo e solte no telão." };
  if (!s.round) return { text: "Todos os prêmios foram entregues. Veja o que você mostraria a cada patrocinador depois da festa.", showReport: true };

  const showReport = s.round.order > 1;
  const winner = s.cards.find((c) => evaluateCard(c.matrix, s.drawnNumbers).hasQuina);
  if (winner && s.drawnNumbers.length > 0) {
    return { text: `Bateu! A cartela ${winner.shortId} fechou a quina. Agora faça o papel do fiscal: confira e avise o locutor.`, verifyCode: winner.shortId };
  }
  const manual = s.round.drawMode === "MANUAL";
  const path = manual ? shortestQuina(s.cards, s.drawnNumbers) : null;
  const tip = path ? `digite ${path.missing.join(", ")} para fechar a quina` : "digite a pedra que saiu";
  if (s.drawnNumbers.length === 0) {
    return {
      text: manual
        ? `Experimente a rodada bônus logo abaixo, ou comece esta rodada com o globo manual: ${tip}.`
        : "Experimente a rodada bônus logo abaixo, ou comece a sortear.",
      showReport,
    };
  }
  return {
    text: manual ? `Globo manual: ${tip}.` : "Abra o telão em outra janela e toque em Sortear Pedra. Faltam poucas para alguém bater!",
    showReport,
  };
}
