// src/app/(marketing)/cadastro/CadastroForm.tsx
"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createSignupCheckout } from "@/actions/signup";
import { isValidCnpj, normalizeDocument } from "@/lib/document";
import { suggestSubdomain } from "@/lib/subdomain";
import { titleCaseName, type CnpjInfo } from "@/lib/cnpjLookup";

type PlanOption = { id: string; name: string; price: number; features: string[] };
type Errors = Partial<Record<"plan" | "orgName" | "document" | "adminName" | "adminEmail" | "phone" | "subdomain" | "eventDate" | "terms", string>>;
type Lookup =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "found"; info: CnpjInfo }
  | { state: "none" };

const input =
  "w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none";

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-bold text-zinc-200 mb-2">{label}</span>
      {children}
      {hint && !error && <span className="block mt-1.5 text-xs text-zinc-500">{hint}</span>}
      {error && <span className="block mt-1.5 text-sm text-red-400">{error}</span>}
    </label>
  );
}

export default function CadastroForm({ plans, initialPlan, rootDomain }: { plans: PlanOption[]; initialPlan: string; rootDomain: string }) {
  const [pending, startTransition] = useTransition();
  const [plan, setPlan] = useState(initialPlan);
  const [orgName, setOrgName] = useState("");
  const [document, setDocument] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });

  // Se a pessoa nunca mexeu no endereço, ele acompanha o nome da entidade.
  const subdomainTouched = useRef(false);
  const orgTouched = useRef(false);
  const lastLookup = useRef("");

  useEffect(() => {
    if (!subdomainTouched.current) setSubdomain(suggestSubdomain(orgName));
  }, [orgName]);

  // Consulta pública do CNPJ: só sugere o nome; nunca atrapalha quem digita à mão.
  useEffect(() => {
    const value = normalizeDocument(document);
    if (value.length !== 14 || !isValidCnpj(value) || lastLookup.current === value) {
      if (value.length !== 14) setLookup({ state: "idle" });
      return;
    }
    lastLookup.current = value;
    setLookup({ state: "loading" });
    const controller = new AbortController();
    fetch(`/api/cnpj/${value}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && json.data) {
          const info = json.data as CnpjInfo;
          setLookup({ state: "found", info });
          if (!orgTouched.current) setOrgName(titleCaseName(info.tradeName ?? info.legalName));
        } else setLookup({ state: "none" });
      })
      .catch((error) => {
        if (error?.name !== "AbortError") setLookup({ state: "none" });
      });
    return () => {
      controller.abort();
      lastLookup.current = ""; // se o mesmo CNPJ voltar a ser digitado, consulta de novo
    };
  }, [document]);

  const selected = plans.find((p) => p.id === plan);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    startTransition(async () => {
      const result = await createSignupCheckout({ plan, orgName, document, adminName, adminEmail, phone, subdomain, eventDate, acceptTerms });
      if (result.ok) {
        window.location.href = result.url; // segue para o checkout do Mercado Pago
        return;
      }
      if (result.errors) setErrors(result.errors);
      setFormError(result.error ?? "Confira os campos destacados.");
    });
  }

  return (
    <form onSubmit={submit} className="space-y-10" noValidate>
      {/* 1. PLANO */}
      <fieldset>
        <legend className="text-lg font-black mb-4">1. Escolha o plano</legend>
        <div className="grid sm:grid-cols-3 gap-4">
          {plans.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => setPlan(p.id)}
              aria-pressed={plan === p.id}
              className={`text-left rounded-2xl p-5 border-2 transition ${
                plan === p.id ? "border-yellow-400 bg-yellow-400/5" : "border-white/10 hover:border-white/25"
              }`}
            >
              <div className="font-black">{p.name}</div>
              <div className="mt-2 text-3xl font-black text-yellow-400">R${p.price}</div>
              <div className="mt-3 text-xs text-zinc-400">{p.features[0]}</div>
            </button>
          ))}
        </div>
        {errors.plan && <p className="mt-2 text-sm text-red-400">{errors.plan}</p>}
      </fieldset>

      {/* 2. ENTIDADE */}
      <fieldset className="space-y-5">
        <legend className="text-lg font-black mb-1">2. Sobre a entidade</legend>

        <Field label="CNPJ (ou CPF)" error={errors.document} hint="Se for CNPJ, buscamos o nome na consulta pública da Receita para você.">
          <input className={input} value={document} onChange={(e) => setDocument(e.target.value)} inputMode="text" autoComplete="off" placeholder="00.000.000/0000-00" maxLength={20} />
        </Field>
        {lookup.state === "loading" && <p className="text-sm text-zinc-400">Consultando CNPJ…</p>}
        {lookup.state === "found" && (
          <p className={`text-sm ${lookup.info.active ? "text-emerald-400" : "text-amber-400"}`}>
            {lookup.info.active ? "✓" : "⚠"} {titleCaseName(lookup.info.legalName)}
            {lookup.info.city ? ` — ${lookup.info.city}${lookup.info.state ? `/${lookup.info.state}` : ""}` : ""} · situação: {lookup.info.statusText}
            {!lookup.info.active && " (você ainda pode contratar, mas confira se o CNPJ está correto)"}
          </p>
        )}
        {lookup.state === "none" && <p className="text-sm text-zinc-500">Não conseguimos consultar agora. Sem problema: preencha os dados abaixo.</p>}

        <Field label="Nome da entidade" error={errors.orgName}>
          <input
            className={input}
            value={orgName}
            onChange={(e) => {
              orgTouched.current = true;
              setOrgName(e.target.value);
            }}
            placeholder="Ex.: Paróquia São José"
            maxLength={120}
          />
        </Field>

        <Field label="Endereço do seu sistema" error={errors.subdomain} hint="Letras minúsculas sem acento, números e hífen. É por ele que sua equipe acessa.">
          <div className="flex items-stretch rounded-xl border border-white/10 bg-white/5 focus-within:border-yellow-400">
            <input
              className="flex-1 min-w-0 bg-transparent px-4 py-3 text-white placeholder:text-zinc-500 focus:outline-none"
              value={subdomain}
              onChange={(e) => {
                subdomainTouched.current = true;
                setSubdomain(e.target.value.toLowerCase());
              }}
              placeholder="paroquia-sao-jose"
              maxLength={30}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <span className="px-4 py-3 text-zinc-400 border-l border-white/10 text-sm flex items-center">.{rootDomain}</span>
          </div>
        </Field>

        {plan === "single" && (
          <Field label="Data prevista do evento" error={errors.eventDate} hint="O acesso vale até 7 dias depois desta data. Se mudar, é só nos avisar.">
            <input type="date" className={input} value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </Field>
        )}
      </fieldset>

      {/* 3. RESPONSÁVEL */}
      <fieldset className="space-y-5">
        <legend className="text-lg font-black mb-1">3. Responsável pela conta</legend>
        <Field label="Seu nome" error={errors.adminName}>
          <input className={input} value={adminName} onChange={(e) => setAdminName(e.target.value)} autoComplete="name" maxLength={100} />
        </Field>
        <Field label="E-mail" error={errors.adminEmail} hint="É o seu login. Digite com atenção.">
          <input type="email" className={input} value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} autoComplete="email" maxLength={254} />
        </Field>
        <Field label="WhatsApp com DDD" error={errors.phone} hint="Para o nosso suporte falar com você.">
          <input type="tel" className={input} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="14 99999-9999" maxLength={20} />
        </Field>
      </fieldset>

      {/* 4. CONFIRMAR */}
      <div className="space-y-4">
        <label className="flex items-start gap-3 text-sm text-zinc-300">
          <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1 h-4 w-4 accent-yellow-400" />
          <span>
            Li e aceito os{" "}
            <a href="/termos" target="_blank" className="underline text-yellow-400">Termos de Uso</a> e a{" "}
            <a href="/privacidade" target="_blank" className="underline text-yellow-400">Política de Privacidade</a>, incluindo a garantia de 7 dias.
          </span>
        </label>
        {errors.terms && <p className="text-sm text-red-400">{errors.terms}</p>}

        {formError && (
          <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-60 active:scale-[.99] transition px-8 py-5 rounded-2xl font-black text-lg shadow-xl shadow-orange-500/25"
        >
          {pending ? "Abrindo o pagamento…" : `Ir para o pagamento${selected ? ` — R$${selected.price}` : ""} →`}
        </button>
        <p className="text-center text-xs text-zinc-500">
          Pagamento seguro pelo Mercado Pago (Pix ou cartão). Garantia de 7 dias com devolução integral.
        </p>
      </div>
    </form>
  );
}
