// src/lib/demo.ts
//
// DEMONSTRAÇÃO PÚBLICA: regras puras, com testes.
//
// Cada visitante ganha um cliente (Tenant) SÓ DELE, com `isDemo = true`, que vence em 2 horas. Assim duas pessoas
// testando ao mesmo tempo não mexem no telão uma da outra, e o que alguém digita não aparece para mais ninguém.
//
// ⚠️ A trava de verdade é `Tenant.isDemo`, no servidor (requireTenant.ts). O prefixo do endereço serve só para
// o proxy decidir redirecionamentos sem consultar o banco.

export const DEMO_TTL_MS = 2 * 60 * 60 * 1000;
/** Teto de demonstrações ao mesmo tempo: protege o banco se o link viralizar ou for abusado. */
export const DEMO_MAX_ACTIVE = 150;

export const DEMO_PREFIX = "demo-";
const DEMO_ID_LENGTH = 10;
const DEMO_RE = new RegExp(`^${DEMO_PREFIX}[a-z0-9]{${DEMO_ID_LENGTH}}$`);

export const isDemoSubdomain = (subdomain: string | null | undefined): boolean => DEMO_RE.test(subdomain ?? "");

const ID_CHARS = "abcdefghijkmnpqrstuvwxyz23456789";
/** `pick` devolve um inteiro de 0 a max (inclusive). No servidor, use o gerador seguro. */
export const newDemoSubdomain = (pick: (max: number) => number): string =>
  DEMO_PREFIX + Array.from({ length: DEMO_ID_LENGTH }, () => ID_CHARS[pick(ID_CHARS.length - 1)]).join("");

/** Telas que a demonstração abre. Tudo que não está aqui fica com cadeado (tela nova já nasce trancada). */
export function isDemoPathOpen(pathname: string): boolean {
  if (["/live", "/projector", "/verify", "/dashboard", "/manual"].includes(pathname)) return true;
  if (/^\/(cartela|manual|entrar)\//.test(pathname)) return true;
  if (/^\/dashboard\/equipe(\/|$)/.test(pathname)) return false;
  return /^\/dashboard\/[^/]+(\/(resultados|patrocinadores|auditoria))?$/.test(pathname);
}

/** Endereço completo do site principal ou de um subdomínio, no computador (localhost) ou no ar. */
export function appOrigin(host: string | null | undefined, rootDomain: string, subdomain?: string): string {
  const sub = subdomain ? `${subdomain}.` : "";
  const local = /(^|\.)localhost(:(\d+))?$/.exec(host ?? "");
  if (local) return `http://${sub}localhost:${local[3] ?? "3000"}`;
  return `https://${sub}${rootDomain}`;
}
