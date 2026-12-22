// src/lib/signupInput.ts
//
// Valida e LIMPA o formulário de cadastro público. Função pura, com testes.
// Nunca confia no que vem do navegador: o plano é conferido contra a lista, o valor NÃO vem daqui
// (o servidor busca o preço em src/config/plans.ts) e o subdomínio passa pela lista de reservados.

import { planTypeFromKey, validateEventDate, type PlanKey, type PlanType } from "./planRules.ts";
import { validateSubdomain } from "./subdomain.ts";
import { checkDocument, type DocumentKind } from "./document.ts";

export type SignupInput = {
  planKey: PlanKey;
  planType: PlanType;
  orgName: string;
  document: string; // CPF ou CNPJ normalizado (maiúsculas, sem pontuação)
  documentKind: DocumentKind;
  adminName: string;
  adminEmail: string; // minúsculas
  phone: string; // só dígitos, DDD + número (10 ou 11 dígitos)
  subdomain: string;
  eventDate: string | null; // "AAAA-MM-DD"; só no Evento Único
};

export type SignupField = "plan" | "orgName" | "document" | "adminName" | "adminEmail" | "phone" | "subdomain" | "eventDate" | "terms";
export type SignupErrors = Partial<Record<SignupField, string>>;
export type SignupCheck = { ok: true; data: SignupInput } | { ok: false; errors: SignupErrors };

// Texto sem caracteres de controle, com espaços repetidos reduzidos.
const cleanText = (v: unknown) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateSignupInput(raw: unknown, now: Date = new Date()): SignupCheck {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: { plan: "Dados inválidos. Recarregue a página e tente de novo." } };
  }
  const r = raw as Record<string, unknown>;
  const errors: SignupErrors = {};

  const planType = planTypeFromKey(r.plan);
  if (!planType) errors.plan = "Escolha um plano.";

  const orgName = cleanText(r.orgName);
  if (orgName.length < 2 || orgName.length > 120) errors.orgName = "Informe o nome da entidade (2 a 120 caracteres).";

  const doc = checkDocument(r.document);
  if (!doc.ok) errors.document = doc.error;

  const adminName = cleanText(r.adminName);
  if (adminName.length < 2 || adminName.length > 100) errors.adminName = "Informe o seu nome (2 a 100 caracteres).";

  const adminEmail = cleanText(r.adminEmail).toLowerCase();
  if (adminEmail.length > 254 || !EMAIL_RE.test(adminEmail)) errors.adminEmail = "Informe um e-mail válido.";

  // Telefone brasileiro: aceita +55, parênteses, traços e espaços. Guarda só DDD + número.
  let phone = typeof r.phone === "string" ? r.phone.replace(/\D/g, "") : "";
  if ((phone.length === 12 || phone.length === 13) && phone.startsWith("55")) phone = phone.slice(2);
  if (phone.length !== 10 && phone.length !== 11) errors.phone = "Informe o WhatsApp com DDD (ex.: 14 99999-9999).";

  const sub = validateSubdomain(r.subdomain);
  if (!sub.ok) errors.subdomain = sub.error;

  let eventDate: string | null = null;
  if (planType === "SINGLE_EVENT") {
    const ev = validateEventDate(r.eventDate, now);
    if (ev.ok) eventDate = ev.value;
    else errors.eventDate = ev.error;
  }

  if (r.acceptTerms !== true) errors.terms = "É preciso aceitar os Termos de Uso e a Política de Privacidade.";

  if (Object.keys(errors).length > 0 || !planType || !doc.ok || !sub.ok) return { ok: false, errors };

  return {
    ok: true,
    data: {
      planKey: r.plan as PlanKey,
      planType,
      orgName,
      document: doc.value,
      documentKind: doc.kind,
      adminName,
      adminEmail,
      phone,
      subdomain: sub.value,
      eventDate,
    },
  };
}
