// src/app/api/cnpj/[cnpj]/route.ts
//
// Consulta pública de CNPJ para o formulário de cadastro (preenche razão social, cidade e situação).
// SÓ SUGERE: se a consulta falhar, o formulário segue normal. Nunca bloqueia a contratação.
//
// Cuidados: valida os dígitos antes de chamar fora (não gasta cota com CNPJ errado), limita por IP,
// guarda o resultado por algumas horas (memória + cache da Vercel) e tenta mais de um provedor.
// CPF não tem consulta pública (LGPD): esta rota só aceita CNPJ.

import { NextResponse } from "next/server";
import { isValidCnpj, normalizeDocument } from "@/lib/document";
import { mapBrasilApi, mapCnpjWs, type CnpjInfo } from "@/lib/cnpjLookup";
import { checkLoginRateLimit, getClientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";

const PROVIDERS: { name: string; url: (cnpj: string) => string; map: (json: unknown) => CnpjInfo | null }[] = [
  { name: "cnpj.ws", url: (c) => `https://publica.cnpj.ws/cnpj/${c}`, map: mapCnpjWs },
  { name: "brasilapi", url: (c) => `https://brasilapi.com.br/api/cnpj/v1/${c}`, map: mapBrasilApi },
];

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; data: CnpjInfo }>();

const reply = (body: unknown, status = 200, cacheable = false) =>
  NextResponse.json(body, {
    status,
    headers: cacheable ? { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } : { "Cache-Control": "no-store" },
  });

export async function GET(req: Request, ctx: { params: Promise<{ cnpj: string }> }) {
  const { cnpj: raw } = await ctx.params;
  const cnpj = normalizeDocument(raw);
  if (!isValidCnpj(cnpj)) return reply({ ok: false, reason: "invalid" }, 400);

  const cached = cache.get(cnpj);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return reply({ ok: true, data: cached.data }, 200, true);

  if (!(await checkLoginRateLimit("cnpj", getClientIp(req.headers)))) {
    return reply({ ok: false, reason: "rate_limited" }, 429);
  }

  let sawNotFound = false;
  for (const provider of PROVIDERS) {
    try {
      const res = await fetch(provider.url(cnpj), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (res.status === 404) {
        sawNotFound = true;
        continue;
      }
      if (!res.ok) {
        console.warn(`[CNPJ_LOOKUP] ${provider.name} respondeu ${res.status}`);
        continue;
      }
      const data = provider.map(await res.json());
      if (!data) continue;

      if (cache.size > 500) cache.clear();
      cache.set(cnpj, { at: Date.now(), data });
      return reply({ ok: true, data }, 200, true);
    } catch (error) {
      console.warn(`[CNPJ_LOOKUP] ${provider.name} falhou:`, error instanceof Error ? error.message : error);
    }
  }

  // Todos falharam: "não encontrado" só se alguém respondeu 404; senão, "indisponível". Nada disso é cacheado.
  return reply({ ok: false, reason: sawNotFound ? "not_found" : "unavailable" }, sawNotFound ? 404 : 503);
}
