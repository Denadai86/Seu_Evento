// src/lib/planRules.ts
//
// REGRAS DOS PLANOS (o que cada plano libera). Funções puras, sem banco, com testes.
// Usadas pelo cadastro público (webhook do Mercado Pago) e pelo "Onboarding Express" do Super Admin,
// para os dois caminhos nunca divergirem.
//
//  • Evento Único : 1 crédito de evento; acesso até 7 dias APÓS a data do evento.
//  • 3 Eventos    : 3 créditos; acesso por 12 meses a partir da contratação.
//  • Anual        : eventos ilimitados (eventCredits = null); acesso por 12 meses a partir da contratação.
//
// Datas de evento são "YYYY-MM-DD" e contam no fuso de Brasília (UTC-3, sem horário de verão).
// O acesso termina às 23:59:59.999 (Brasília) do último dia.

export type PlanType = "SINGLE_EVENT" | "THREE_EVENTS" | "ANNUAL";

/** Os ids de src/config/plans.ts (o que vem da URL/formulário) → o tipo do banco. */
export const PLAN_KEY_TO_TYPE = {
  single: "SINGLE_EVENT",
  pack: "THREE_EVENTS",
  annual: "ANNUAL",
} as const satisfies Record<string, PlanType>;

export type PlanKey = keyof typeof PLAN_KEY_TO_TYPE;

/** Converte o id do plano vindo de fora. Qualquer valor desconhecido vira null (nunca confie no cliente). */
export function planTypeFromKey(key: unknown): PlanType | null {
  if (typeof key !== "string") return null;
  return Object.prototype.hasOwnProperty.call(PLAN_KEY_TO_TYPE, key)
    ? PLAN_KEY_TO_TYPE[key as PlanKey]
    : null;
}

const BRT_OFFSET_HOURS = 3;
const SINGLE_EVENT_GRACE_DAYS = 7;
const MAX_EVENT_DATE_AHEAD_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

type DateParts = { y: number; m: number; d: number };

/** "YYYY-MM-DD" estrito e que exista no calendário (rejeita 2026-02-30). */
export function parseDateOnly(value: unknown): DateParts | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

/** A data de hoje em Brasília. */
export function todayInBrasilia(now: Date = new Date()): DateParts {
  const shifted = new Date(now.getTime() - BRT_OFFSET_HOURS * 60 * 60 * 1000);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate() };
}

const dayNumber = ({ y, m, d }: DateParts) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);

/** 23:59:59.999 de Brasília do dia informado (o dia pode "estourar" o mês: d + 7 funciona). */
function endOfDayInBrasilia(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m - 1, d, 23 + BRT_OFFSET_HOURS, 59, 59, 999));
}

export type EventDateCheck = { ok: true; value: string } | { ok: false; error: string };

/**
 * Data prevista do evento no cadastro público (Evento Único): obrigatória, não pode ser passada
 * e não pode passar de ~12 meses (evita crédito "eterno" e erro de digitação como o ano 2062).
 */
export function validateEventDate(value: unknown, now: Date = new Date()): EventDateCheck {
  const parts = parseDateOnly(value);
  if (!parts) return { ok: false, error: "Informe a data prevista do evento (dia/mês/ano)." };
  const diff = dayNumber(parts) - dayNumber(todayInBrasilia(now));
  if (diff < 0) return { ok: false, error: "A data do evento não pode ser no passado." };
  if (diff > MAX_EVENT_DATE_AHEAD_DAYS) return { ok: false, error: "A data do evento deve ser em até 12 meses." };
  return { ok: true, value: (value as string).trim() };
}

export type Entitlements = {
  /** Fim do acesso. null = sem data limite (ex.: Evento Único criado sem data prevista). */
  expiresAt: Date | null;
  /** Eventos que ainda podem ser criados. null = ilimitado. */
  eventCredits: number | null;
};

/**
 * O que o plano libera. `eventDate` só importa no Evento Único.
 * Data informada mas inválida → erro (melhor falhar do que liberar acesso sem prazo por engano).
 */
export function entitlementsFor(
  planType: PlanType,
  eventDate?: string | null,
  now: Date = new Date()
): Entitlements {
  if (planType === "SINGLE_EVENT") {
    let expiresAt: Date | null = null;
    if (eventDate) {
      const parts = parseDateOnly(eventDate);
      if (!parts) throw new Error("Data do evento inválida.");
      expiresAt = endOfDayInBrasilia(parts.y, parts.m, parts.d + SINGLE_EVENT_GRACE_DAYS);
    }
    return { expiresAt, eventCredits: 1 };
  }

  const expiresAt = new Date(now.getTime());
  expiresAt.setUTCFullYear(expiresAt.getUTCFullYear() + 1);
  return { expiresAt, eventCredits: planType === "THREE_EVENTS" ? 3 : null };
}