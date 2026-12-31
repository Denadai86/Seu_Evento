// src/lib/subdomain.ts
//
// Validação do subdomínio que o cliente escolhe no cadastro (nome.acaoleve.dev.br). Função pura, com testes.
//
// ⚠️ SEGURANÇA: o src/proxy.ts reescreve "qualquercoisa.acaoleve.dev.br" para "/qualquercoisa/...".
// Se alguém registrar um subdomínio com o MESMO nome de uma pasta de rota (ex.: "admin"), o endereço
// admin.acaoleve.dev.br cairia nessa rota. Por isso toda pasta de primeiro nível de src/app e todo
// caminho público/privado tem de estar em RESERVED_SUBDOMAINS.
// 👉 Criou uma rota nova na raiz (src/app/<nome>)? Acrescente "<nome>" aqui (o teste lembra).
//
// Só vale para cadastros NOVOS: clientes que já existem (ex.: "sjose", "3eventos") não são afetados.

import { DEMO_PREFIX } from "./demo.ts";

export const SUBDOMAIN_MIN = 3;
export const SUBDOMAIN_MAX = 30;

export const RESERVED_SUBDOMAINS: readonly string[] = [
  // rotas da aplicação (pastas de src/app e caminhos do proxy)
  "admin", "api", "entrar", "imprimir", "termos", "privacidade", "cadastro", "guias", "dashboard", "vendas", "live",
  "gestao", "projector", "verify", "cartela", "print", "manual", "sitemap", "robots", "opengraph-image",
  "subdomain", "marketing", "login", "logout", "auth", "signin", "signup", "cadastrar", "obrigado",
  // infraestrutura e e-mail
  "www", "app", "web", "mail", "email", "smtp", "imap", "pop", "ftp", "ns", "ns1", "ns2", "mx", "cdn",
  "static", "assets", "files", "img", "images", "media", "dev", "staging", "stage", "test", "teste", "demo",
  "preview", "beta", "sandbox", "localhost", "root", "internal", "intranet", "vpn", "git", "status",
  // pagamentos e conta (evita golpes/engano)
  "webhook", "webhooks", "pagamento", "pagamentos", "checkout", "billing", "pix", "pay", "payments",
  "painel", "conta", "minha-conta", "account", "secure", "seguranca", "security", "oficial", "official",
  // marca e atendimento
  "seuevento", "seu-evento", "acaoleve", "acao-leve", "suporte", "support", "ajuda", "help", "contato",
  "contact", "atendimento", "financeiro", "blog", "docs", "loja", "store", "news", "noticias", "abuse",
  "postmaster", "hostmaster", "webmaster", "noreply", "no-reply", "administrador", "administrator",
] as const;

const RESERVED_SET = new Set(RESERVED_SUBDOMAINS);

export type SubdomainCheck = { ok: true; value: string } | { ok: false; error: string };

/** Minúsculas e sem espaços nas pontas. Não "conserta" caracteres inválidos: quem decide é o validate. */
export const normalizeSubdomain = (raw: unknown): string => String(raw ?? "").trim().toLowerCase();

/**
 * Letras minúsculas sem acento, números e hífen (não no começo/fim, nunca dois seguidos:
 * "xn--" é reservado a domínios internacionais). Entre 3 e 30 caracteres. Fora da lista de reservados.
 */
export function validateSubdomain(raw: unknown): SubdomainCheck {
  // Só texto: um número (123) ou objeto vindo de fora nunca vira subdomínio por conversão silenciosa.
  if (typeof raw !== "string") return { ok: false, error: "Informe o endereço desejado." };
  const value = normalizeSubdomain(raw);

  if (value.length < SUBDOMAIN_MIN || value.length > SUBDOMAIN_MAX) {
    return { ok: false, error: `O endereço deve ter entre ${SUBDOMAIN_MIN} e ${SUBDOMAIN_MAX} caracteres.` };
  }
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(value)) {
    return { ok: false, error: "Use apenas letras minúsculas sem acento, números e hífen (não no começo nem no fim)." };
  }
  if (value.includes("--")) {
    return { ok: false, error: "Não use dois hífens seguidos." };
  }
  // "demo-..." é das demonstrações públicas: um cliente com esse endereço seria tratado como demonstração.
  if (RESERVED_SET.has(value) || value.startsWith(DEMO_PREFIX)) {
    return { ok: false, error: "Este endereço não está disponível. Escolha outro." };
  }
  return { ok: true, value };
}

/**
 * Sugestão a partir do nome da entidade: "Paróquia São José — Festa" → "paroquia-sao-jose-festa".
 * Pode devolver algo curto/reservado; o formulário valida de novo com validateSubdomain.
 */
export function suggestSubdomain(name: unknown): string {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SUBDOMAIN_MAX)
    .replace(/-+$/g, "");
}