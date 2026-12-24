// src/lib/drawRules.ts
//
// REGRAS DO SORTEIO (função pura, com testes). Cada rodada tem UM modo:
//   • DIGITAL → o sistema sorteia a pedra.
//   • MANUAL  → a pedra sai do GLOBO físico e o locutor digita o número.
// O modo trava na primeira pedra: trocar no meio da rodada abriria espaço para desconfiança.

export type DrawMode = "DIGITAL" | "MANUAL";

export const DRAW_MODE_LABEL: Record<DrawMode, string> = {
  DIGITAL: "Digital",
  MANUAL: "Globo manual",
};

export const isDrawMode = (v: unknown): v is DrawMode => v === "DIGITAL" || v === "MANUAL";

export const TOTAL_BALLS = 75;

export function ballLetter(n: number): "B" | "I" | "N" | "G" | "O" {
  return n <= 15 ? "B" : n <= 30 ? "I" : n <= 45 ? "N" : n <= 60 ? "G" : "O";
}

/** "N 43": é como a pedra é cantada (e o que o locutor confere antes de confirmar). */
export const ballLabel = (n: number) => `${ballLetter(n)} ${n}`;

export type BallCheck = { ok: true; ball: number } | { ok: false; error: string };

/** Confere a pedra digitada pelo locutor. A mesa usa para avisar na hora; o SERVIDOR usa para decidir. */
export function checkTypedBall(input: unknown, drawn: readonly number[]): BallCheck {
  const text = String(input ?? "").trim();
  const ball = /^\d{1,2}$/.test(text) ? Number(text) : NaN;
  if (!Number.isInteger(ball) || ball < 1 || ball > TOTAL_BALLS) {
    return { ok: false, error: `Digite um número de 1 a ${TOTAL_BALLS}.` };
  }
  const position = drawn.indexOf(ball);
  if (position >= 0) return { ok: false, error: `A pedra ${ballLabel(ball)} já saiu (foi a ${position + 1}ª).` };
  return { ok: true, ball };
}

/**
 * Avisos de bingo que deixam de valer quando a ÚLTIMA pedra é desfeita: os que só fecharam por causa dela.
 * Quem fechou numa pedra anterior continua na fila.
 */
export function claimsBrokenByUndo<T extends { closedAtDraw: number | null }>(claims: readonly T[], countAfterUndo: number): T[] {
  return claims.filter((c) => c.closedAtDraw === null || c.closedAtDraw > countAfterUndo);
}
