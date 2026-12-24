// src/app/[subdomain]/live/BonusPanel.tsx
"use client";

import { useEffect, useState, useTransition } from "react";
import { Gift } from "lucide-react";
import { confirmBonusWinner, drawBonusCard, finishBonus, getBonusPlan, markBonusAbsent, startBonus, type BonusInput } from "@/actions/bonus";
import { bonusFilterLabel } from "@/lib/bonusRules";
import type { CardType } from "@/lib/cardPricing";
import { useBonusReveal, type BonusView } from "@/components/bonus/useBonusReveal";

type Plan = Awaited<ReturnType<typeof getBonusPlan>>;
type Result = { success: true } | { success: false; error: string };

const FIELD = "min-w-0 bg-black/50 border border-violet-700/60 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#ca8a04]";
const PRIMARY = "bg-gradient-to-b from-[#fef08a] to-[#ca8a04] text-black font-black rounded-2xl px-6 py-4 text-lg disabled:opacity-40";
const SECONDARY = "border border-violet-500/60 text-violet-100 hover:bg-violet-900/50 font-bold rounded-2xl px-5 py-3 text-sm disabled:opacity-40";

// RODADA BÔNUS na mesa do locutor. `canStart` = sem pedra na mesa (entre um bingo e outro).
export default function BonusPanel({ eventId, bonus, canStart, sponsors, onChanged }: {
  eventId: string;
  bonus: BonusView | null | undefined;
  canStart: boolean;
  sponsors: { id: string; name: string }[];
  onChanged: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [adHoc, setAdHoc] = useState(false);
  const [prizeName, setPrizeName] = useState("");
  const [sponsorId, setSponsorId] = useState("");
  const [filter, setFilter] = useState<"" | CardType>("");
  const { pick, revealed, spinning, face } = useBonusReveal(bonus);
  const bonusId = bonus?.id ?? null;

  // Lista e contagem só interessam com a mesa livre. Relê a cada 15 s: um acerto na tesouraria muda quem concorre.
  useEffect(() => {
    if (!canStart || bonusId) return;
    let alive = true;
    const load = () => getBonusPlan(eventId).then((p) => { if (alive) setPlan(p); }).catch(console.error);
    load();
    const timer = setInterval(load, 15_000);
    return () => { alive = false; clearInterval(timer); };
  }, [eventId, canStart, bonusId]);

  const run = (action: () => Promise<Result>, after?: () => void) =>
    startTransition(async () => {
      setError("");
      try {
        const res = await action();
        if (res.success) after?.();
        else setError(res.error);
      } catch {
        setError("Sem resposta do servidor. Confira a tela antes de tentar de novo.");
      }
      onChanged();
    });

  const errorLine = error && <p role="alert" className="mt-3 text-sm font-bold text-red-300">{error}</p>;

  // ── NO AR ──
  if (bonus) {
    const winner = pick?.status === "WINNER";
    const askName = !!pick && revealed && (pick.status === "PENDING" || editing);
    return (
      <section aria-label="Rodada bônus" className="bg-violet-950/70 border-2 border-violet-400 rounded-3xl p-5 md:p-6 shadow-[0_0_30px_rgba(139,92,246,0.35)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-black text-[#fef08a]"><Gift size={18} /> Rodada bônus no telão</p>
            <p className="text-2xl font-black text-white break-words">{bonus.prizeName}</p>
            <p className="text-sm text-violet-200">
              {bonusFilterLabel(bonus.cardFilter)}{bonus.sponsor && ` • oferecido por ${bonus.sponsor.name}`}
            </p>
          </div>
          {(!pick || pick.status !== "PENDING") && (
            <button type="button" disabled={pending} className={SECONDARY} onClick={() => run(() => finishBonus(eventId, bonus.id), () => { setName(""); setEditing(false); })}>
              {pick ? "Encerrar bônus" : "Cancelar e voltar"}
            </button>
          )}
        </div>

        {pick && (
          <div className="mt-4 rounded-2xl bg-black/40 px-5 py-4">
            <p className={`font-mono text-4xl md:text-5xl font-black tracking-widest ${pick.status === "ABSENT" ? "text-violet-500 line-through" : "text-[#fef08a]"}`}>
              {revealed ? pick.card : face}
            </p>
            <p className="mt-1 text-sm text-violet-200">
              {spinning
                ? "Suspense no telão…"
                : winner
                  ? `Ganhador(a): ${pick.winnerName}`
                  : pick.status === "ABSENT"
                    ? "Não apareceu. Sorteie outra ou encerre."
                    : `Entre ${pick.eligibleCount} ${pick.eligibleCount === 1 ? "cartela paga" : "cartelas pagas"}${pick.seller ? ` • vendida por ${pick.seller}` : ""}`}
            </p>
          </div>
        )}

        {(!pick || pick.status === "ABSENT") && (
          <button type="button" disabled={pending} className={`${PRIMARY} mt-4 w-full`} onClick={() => run(() => drawBonusCard(eventId, bonus.id, pick?.id ?? null))}>
            {pick ? "Sortear outra cartela" : "Sortear cartela"}
          </button>
        )}

        {askName && (
          <form
            className="mt-4 flex flex-col md:flex-row gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => confirmBonusWinner(eventId, bonus.id, pick.id, name), () => { setName(""); setEditing(false); });
            }}
          >
            <input aria-label="Nome do ganhador" placeholder="Nome do ganhador" value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} className={`${FIELD} flex-1 text-base`} />
            <button type="submit" disabled={pending || !name.trim()} className={PRIMARY}>{editing ? "Salvar nome" : "Está aqui: ganhou!"}</button>
            {!editing && (
              <button
                type="button"
                disabled={pending}
                className={SECONDARY}
                onClick={() => {
                  if (!confirm(`Ninguém apareceu com a cartela ${pick.card}? Ela sai deste bônus e fica registrada como ausente na auditoria.`)) return;
                  run(() => markBonusAbsent(eventId, bonus.id, pick.id), () => setName(""));
                }}
              >
                Ausente
              </button>
            )}
          </form>
        )}
        {winner && !editing && (
          <button type="button" className="mt-3 text-sm font-bold text-violet-200 underline underline-offset-2" onClick={() => { setName(pick.winnerName ?? ""); setEditing(true); }}>
            Corrigir o nome
          </button>
        )}
        {errorLine}
      </section>
    );
  }

  // ── MESA LIVRE: programados e encaixe na hora ──
  if (!canStart || !plan) return null;

  const countText = (f: CardType | null) => {
    const c = plan.counts[f ?? "ALL"];
    return `${c.eligible} concorrendo${c.unsettled ? `, ${c.unsettled} com voluntários sem acerto (não concorrem)` : ""}`;
  };
  const adHocInput: BonusInput = { prizeName, sponsorId: sponsorId || null, cardFilter: filter || null };

  return (
    <section aria-label="Rodada bônus" className="bg-violet-950/40 border border-violet-700/50 rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-black text-violet-100"><Gift size={18} className="text-[#fef08a]" /> Rodada bônus</h2>
        <button type="button" aria-expanded={adHoc} className="text-sm font-bold text-violet-200 underline underline-offset-2" onClick={() => setAdHoc((v) => !v)}>
          {adHoc ? "Fechar" : "Encaixar um bônus agora"}
        </button>
      </div>

      {plan.planned.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {plan.planned.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 bg-black/30 rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <p className="font-black text-white break-words">{b.prizeName}</p>
                <p className="text-xs text-violet-200/80">
                  {bonusFilterLabel(b.cardFilter)}: {countText(b.cardFilter)}{b.sponsorName && ` • ${b.sponsorName}`}
                </p>
              </div>
              <button type="button" disabled={pending} className={SECONDARY} onClick={() => run(() => startBonus(eventId, b.id))}>Pôr no telão</button>
            </li>
          ))}
        </ul>
      ) : (
        !adHoc && <p className="mt-2 text-sm text-violet-200/70">Nenhum bônus programado. {countText(null)}.</p>
      )}

      {adHoc && (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => startBonus(eventId, adHocInput), () => { setPrizeName(""); setSponsorId(""); setFilter(""); setAdHoc(false); });
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input aria-label="Prêmio do bônus" placeholder="Prêmio (ex.: cesta básica)" value={prizeName} maxLength={80} onChange={(e) => setPrizeName(e.target.value)} className={FIELD} />
            <select aria-label="Patrocinador do bônus" value={sponsorId} onChange={(e) => setSponsorId(e.target.value)} className={FIELD}>
              <option value="">Sem patrocinador</option>
              {sponsors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select aria-label="Quem concorre" value={filter} onChange={(e) => setFilter(e.target.value as "" | CardType)} className={FIELD}>
              <option value="">{bonusFilterLabel(null)}</option>
              <option value="QUINA">{bonusFilterLabel("QUINA")}</option>
              <option value="FULL_HOUSE">{bonusFilterLabel("FULL_HOUSE")}</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-violet-200/80">{countText(filter || null)}</p>
            <button type="submit" disabled={pending || !prizeName.trim()} className={SECONDARY}>Pôr no telão</button>
          </div>
        </form>
      )}
      {errorLine}
    </section>
  );
}
