// src/app/[subdomain]/live/BingoGame.tsx
"use client";

import { useState, useTransition, useMemo, useEffect, useRef } from "react";
import useSWR from "swr";
import { signOut } from "next-auth/react"; // 🔥 Importação do Client-side Logout
import { 
  drawNextNumber, 
  registerManualBall,
  undoLastBall,
  setRoundDrawMode,
  resetGame, 
  checkCard, 
  toggleBoardVisibility, 
  getEventCards, 
  reopenDecision,
  completeCurrentPrizeAndNext 
} from "@/actions/bingo";
import ClaimsQueue from "./ClaimsQueue";
import BonusPanel from "./BonusPanel";
import { MonitorPlay, Copy, CheckCircle2, Search, XCircle, Eye, EyeOff, Trophy, LogOut, Lock, Undo2 } from "lucide-react";
import { notifyProjector } from "@/lib/projectorSync";
import { evaluateCard } from "@/lib/bingoRules";
import { cardCanWin } from "@/lib/cardPricing";
import { DRAW_MODE_LABEL, TOTAL_BALLS, ballLabel, checkTypedBall, type DrawMode } from "@/lib/drawRules";

const fetcher = (url: string) => fetch(url).then((res) => res.json());

type SponsorView = { id: string; name: string; logoUrl: string | null } | null;

// Linha do painel de patrocinadores da mesa do locutor
function SponsorRow({ label, sponsor, highlight }: { label: string; sponsor: SponsorView; highlight?: boolean }) {
  return (
    <div
      className={`flex items-center gap-4 rounded-2xl border px-4 py-3 ${
        highlight
          ? "border-[#ca8a04] bg-[#ca8a04]/10 shadow-[0_0_20px_rgba(202,138,4,0.2)]"
          : "border-emerald-900/40 bg-black/30"
      }`}
    >
      <div className="w-14 h-14 shrink-0 rounded-xl bg-black/40 border border-emerald-900/40 flex items-center justify-center overflow-hidden">
        {sponsor?.logoUrl ? (
          <img src={sponsor.logoUrl} alt={sponsor.name} className="max-h-12 max-w-12 object-contain" />
        ) : (
          <span className="text-emerald-900 text-xs font-bold">—</span>
        )}
      </div>
      <div className="min-w-0">
        <p className={`text-[10px] font-black uppercase tracking-widest ${highlight ? "text-[#fef08a]" : "text-emerald-400/50"}`}>
          {label}
        </p>
        <p className={`font-black truncate ${highlight ? "text-xl text-white" : "text-base text-emerald-100/70"}`}>
          {sponsor ? sponsor.name : "—"}
        </p>
      </div>
    </div>
  );
}

interface BingoGameProps {
  eventId: string;
  eventName: string;
  initialDrawn: number[];
  sponsors: { id: string; name: string; logoUrl: string | null; }[];
}

const formatBall = (num: number | null) => {
  if (!num) return { letter: "", number: "--" };
  if (num <= 15) return { letter: "B", number: num };
  if (num <= 30) return { letter: "I", number: num };
  if (num <= 45) return { letter: "N", number: num };
  if (num <= 60) return { letter: "G", number: num };
  return { letter: "O", number: num };
};

export default function BingoGame({ eventId, eventName, initialDrawn, sponsors }: BingoGameProps) {
  const [isPending, startTransition] = useTransition();
  const [spinning, setSpinning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false); // 🔥 Estado para o botão de sair
  const [displayNumber, setDisplayNumber] = useState<number | null>(initialDrawn[initialDrawn.length - 1] || null);

  // GLOBO MANUAL: a pedra digitada (ou tocada na grade) que ainda NÃO foi para o telão
  const [typed, setTyped] = useState("");
  const [manualError, setManualError] = useState("");
  const typedInputRef = useRef<HTMLInputElement>(null);

  const [auditCode, setAuditCode] = useState("");
  const [auditResult, setAuditResult] = useState<any>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [cards, setCards] = useState<any[]>([]);

  useEffect(() => {
    getEventCards(eventId).then(res => setCards(res.cards)).catch(console.error);
  }, [eventId]);

  const { data, mutate } = useSWR(`/api/bingo/state?eventId=${eventId}`, fetcher, {
    refreshInterval: 1500, 
  });

  // Atualiza a mesa E avisa o telão (mesmo navegador) no mesmo instante
  const refresh = () => {
    mutate();
    notifyProjector(eventId);
  };

  const drawnNumbers: number[] = data?.drawnNumbers || [];
  const showBoard = data?.showBoard !== false;
  const currentPrize = data?.currentPrize || null;
  const currentSponsor: SponsorView = data?.currentSponsor ?? null;
  const nextSponsor: SponsorView = data?.nextSponsor ?? null;
  const drawMode: DrawMode = currentPrize?.drawMode === "MANUAL" ? "MANUAL" : "DIGITAL";
  const isManual = drawMode === "MANUAL";
  const roundStarted = drawnNumbers.length > 0; // o modo trava na primeira pedra
  const bonusLive = !!data?.bonus;
  const decided = !!data?.bingoConfirmed || bonusLive; // ganhador ou rodada bônus no telão: a mesa espera
  const lastBall = drawnNumbers[drawnNumbers.length - 1] ?? null;
  const typedCheck = typed ? checkTypedBall(typed, drawnNumbers) : null;
  const sponsorCount: number = data?.sponsors?.length ?? sponsors.length;

  const board = useMemo(() => [
    { letter: "B", range: [1, 15] },
    { letter: "I", range: [16, 30] },
    { letter: "N", range: [31, 45] },
    { letter: "G", range: [46, 60] },
    { letter: "O", range: [61, 75] },
  ], []);

  // "Na cara do gol" mede o que a rodada atual PREMIA:
  //  • Quina → quantas pedras faltam para fechar a linha mais próxima (mostra até 2)
  //  • Cartela cheia → quantas faltam para a cartela toda (mostra até 4)
  // (antes media sempre cartela cheia: numa rodada de quina, toda cartela da lista já tinha ganhado)
  const isQuinaRound = currentPrize?.type === "QUINA";
  const ranking = useMemo(() => {
    if (!cards.length || drawnNumbers.length === 0) return [];
    const limit = isQuinaRound ? 2 : 4;
    return cards
      // Cartela de um tipo só concorre à rodada do mesmo tipo (as antigas, sem tipo, concorrem a todas).
      .filter((card: any) => cardCanWin(card.type, currentPrize?.type))
      .map((card: any) => {
        const ev = evaluateCard(card.matrix, drawnNumbers);
        return { shortId: card.shortId as string, remaining: isQuinaRound ? ev.quinaMissing : ev.fullMissing };
      })
      .filter((c: { remaining: number }) => c.remaining <= limit)
      .sort((a: { remaining: number }, b: { remaining: number }) => a.remaining - b.remaining)
      .slice(0, 10);
  }, [cards, drawnNumbers, isQuinaRound, currentPrize?.type]);

  const handleDraw = () => {
    startTransition(async () => {
      const previousNumber = displayNumber;

      // 🎰 O giro começa NO CLIQUE (antes ele só começava depois da resposta do servidor).
      setSpinning(true);
      const spinTimer = setInterval(() => setDisplayNumber(Math.floor(Math.random() * 75) + 1), 60);
      const minSpin = new Promise((r) => setTimeout(r, 500));

      const res = await drawNextNumber(eventId);

      // 📡 Avisa o telão ASSIM que o servidor confirma — sem esperar o fim do giro daqui.
      if (res?.success) {
        notifyProjector(eventId, {
          type: "draw",
          drawnNumbers: res.drawnNumbers,
          currentSponsor: res.currentSponsor,
          nextSponsor: res.nextSponsor,
        });
      }

      await minSpin;
      clearInterval(spinTimer);

      if (res?.success) {
        setDisplayNumber(res.latest);
        // Atualiza a mesa na hora com o que o servidor devolveu e revalida em seguida
        mutate(
          (prev: any) => ({
            ...(prev ?? {}),
            drawnNumbers: res.drawnNumbers,
            currentSponsor: res.currentSponsor,
            nextSponsor: res.nextSponsor,
          }),
          { revalidate: true }
        );
      } else {
        setDisplayNumber(previousNumber); // falhou: volta a mostrar a última pedra de verdade
        if (res?.error) alert(res.error);
      }

      setSpinning(false);
    });
  };

  // Atualiza telão e mesa com o que o servidor devolveu (pedra registrada ou desfeita).
  const applyTable = (res: { drawnNumbers: number[]; currentSponsor: SponsorView; nextSponsor: SponsorView }) => {
    const { drawnNumbers: drawn, currentSponsor: current, nextSponsor: next } = res;
    notifyProjector(eventId, { type: "draw", drawnNumbers: drawn, currentSponsor: current, nextSponsor: next });
    setDisplayNumber(drawn[drawn.length - 1] ?? null);
    mutate((prev: any) => ({ ...(prev ?? {}), drawnNumbers: drawn, currentSponsor: current, nextSponsor: next }), { revalidate: true });
  };

  const handleManualBall = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending || decided) return;
    const check = checkTypedBall(typed, drawnNumbers);
    if (!check.ok) {
      setManualError(check.error);
      return;
    }
    // No notebook o cursor continua no campo; no tablet não abre o teclado à toa.
    const keepFocus = document.activeElement === typedInputRef.current;
    startTransition(async () => {
      const res = await registerManualBall(eventId, check.ball);
      if (res?.success) {
        applyTable(res);
        setTyped("");
        setManualError("");
      } else {
        setManualError(res?.error ?? "Não foi possível registrar a pedra.");
        mutate();
      }
      if (keepFocus) typedInputRef.current?.focus();
    });
  };

  const handleUndoBall = () => {
    if (lastBall === null) return;
    if (!confirm(`Desfazer a pedra ${ballLabel(lastBall)}?\n\nEla sai do telão e fica registrada na auditoria. Aviso de bingo que só fechou com ela sai da fila.`)) return;
    startTransition(async () => {
      const res = await undoLastBall(eventId, lastBall);
      if (res.success) {
        applyTable(res);
        setManualError("");
        if (res.discarded > 0) alert(`${res.discarded} aviso(s) de bingo saíram da fila: só fechavam com a pedra desfeita.`);
      } else {
        alert(res.error);
        mutate();
      }
    });
  };

  const handleChangeMode = (mode: DrawMode) => {
    if (!currentPrize || mode === drawMode) return;
    startTransition(async () => {
      const res = await setRoundDrawMode(eventId, currentPrize.id, mode);
      if (!res.success) alert(res.error);
      setTyped("");
      setManualError("");
      refresh();
    });
  };

  const handleReset = () => {
    if (!confirm("Isso vai zerar a mesa atual. Tem certeza?")) return;
    startTransition(async () => {
      await resetGame(eventId);
      setDisplayNumber(null);
      setAuditResult(null);
      refresh();
    });
  };

  const handleToggleBoard = () => {
    startTransition(async () => {
      await toggleBoardVisibility(eventId, !showBoard);
      refresh();
    });
  };

  const handleNextRound = (prizeId: string) => {
    if (!confirm("Confirmar encerramento desta rodada? Isso salvará o ganhador atual e limpará o painel para o próximo prêmio!")) return;
    startTransition(async () => {
      const res = await completeCurrentPrizeAndNext(eventId, prizeId);
      if (res.success) {
        setDisplayNumber(null);
        setAuditResult(null);
        refresh();
      } else if ("error" in res && res.error) {
        alert(res.error); // por exemplo: ainda há aviso de bingo aguardando decisão
      }
    });
  };

  const handleCopyLink = () => {
    // 🔥 Atualizado para utilizar o novo domínio da aplicação em produção de forma dinâmica
    navigator.clipboard.writeText(`${window.location.origin}/projector?event=${eventId}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditCode) return;
    setAuditLoading(true);
    setAuditError("");
    setAuditResult(null);
    const res = await checkCard(auditCode);
    if (res.success && res.card && res.card.eventId === eventId) setAuditResult(res.card);
    else setAuditError(res.card?.eventId !== eventId ? "Cartela de outro evento!" : "Cartela não encontrada.");
    setAuditLoading(false);
  };

  // No globo manual a bola mostra o que está sendo digitado, para conferir ANTES de ir para o telão.
  const previewing = isManual && !!typedCheck?.ok;
  const currentBall = formatBall(previewing && typedCheck?.ok ? typedCheck.ball : displayNumber);

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#113a20] via-[#081a0e] to-black text-white p-4 md:p-8 font-sans">
      
      {/* HEADER */}
      <div className="flex flex-col xl:flex-row justify-between items-center mb-10 gap-6">
        <h1 className="text-3xl font-black text-[#fef08a] tracking-wide drop-shadow-[0_2px_10px_rgba(254,240,138,0.2)]">🎰 {eventName}</h1>
        <div className="flex flex-wrap items-center justify-center gap-4 xl:gap-6 bg-black/40 px-6 py-3 rounded-2xl border border-emerald-900/50 shadow-xl backdrop-blur-sm">
          <div className="flex gap-4">{sponsors.slice(0, 3).map((s) => s.logoUrl ? <img key={s.id} src={s.logoUrl} className="h-8 opacity-80 object-contain" alt={s.name} /> : null)}</div>
          <div className="hidden sm:block h-6 w-px bg-emerald-900/50"></div>
          
          <button onClick={() => window.open(`/projector?event=${eventId}`, 'Telao_Bingo', 'width=1280,height=720,toolbar=no,location=no,status=no,menubar=no,scrollbars=no')} className="flex items-center gap-2 text-sm font-bold text-emerald-200/70 hover:text-[#fef08a] transition-colors">
            <MonitorPlay size={18} /> <span className="hidden sm:inline">Telão Pop-up</span>
          </button>
          
          <div className="hidden sm:block h-6 w-px bg-emerald-900/50"></div>
          
          <button onClick={handleCopyLink} className={`flex items-center gap-2 text-sm font-bold transition-colors ${copied ? "text-[#fef08a]" : "text-emerald-200/70 hover:text-[#fef08a]"}`}>
            {copied ? <CheckCircle2 size={18} /> : <Copy size={18} />} <span className="hidden sm:inline">{copied ? "Copiado!" : "Link do Telão"}</span>
          </button>
          
          <div className="hidden sm:block h-6 w-px bg-emerald-900/50"></div>
          
          {/* 🔥 BOTÃO DE LOGOUT CORRIGIDO PARA CLIENT COMPONENT */}
          <button 
            onClick={async () => {
              setIsLoggingOut(true);
              await signOut({ callbackUrl: "/entrar" });
            }}
            disabled={isLoggingOut}
            className="flex items-center gap-2 text-sm font-bold text-red-400 hover:text-red-300 transition-colors disabled:opacity-50"
          >
            <LogOut size={18} /> <span className="hidden sm:inline">{isLoggingOut ? "Saindo..." : "Sair do Sistema"}</span>
          </button>

        </div>
      </div>

      {/* RODADA DA VEZ */}
      {currentPrize ? (
        <div className="bg-violet-900/40 border border-violet-500/50 text-violet-200 px-6 py-4 rounded-2xl mb-8 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-4">
            <div className="bg-violet-500/20 p-3 rounded-full text-violet-400">
              <Trophy size={28} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-violet-400 mb-1">Rodada Ativa</p>
              <p className="text-2xl font-black">{currentPrize.prizeName} <span className="text-sm font-normal opacity-70">({currentPrize.type === "QUINA" ? "Quina" : "Cartela Cheia"})</span></p>
            </div>
          </div>
          <div className="text-sm text-violet-300 bg-violet-950/60 border border-violet-800 px-4 py-2 rounded-xl font-medium">
            Prêmio: {currentPrize.name}
          </div>
        </div>
      ) : (
        <div className="bg-slate-900/50 border border-slate-800 text-slate-400 px-6 py-4 rounded-2xl mb-8 text-center font-bold">
          🏆 Todos os prêmios agendados foram entregues! Fim do evento.
        </div>
      )}

      {/* CONTRATO DE BINGO (5 E 6 UNIFICADOS) */}
      <div className="max-w-[1400px] mx-auto mb-6">
        {!data?.bingoConfirmed && (data?.claims ?? []).some((c: { status: string }) => c.status === "PENDING") && (
          <ClaimsQueue eventId={eventId} claims={data.claims} onChanged={() => refresh()} />
        )}

        {data?.bingoConfirmed && currentPrize && (
          <div className="bg-emerald-500 text-white p-6 rounded-3xl flex flex-col md:flex-row items-center justify-between border-4 border-white shadow-[0_0_30px_rgba(16,185,129,0.5)] gap-4">
            <div>
              <p className="font-black uppercase text-xs tracking-tighter text-emerald-900">🎉 FESTA ROLANDO NO TELÃO DO PROJETOR!</p>
              <p className="text-2xl font-black">
                {(data.winners?.length ?? 0) > 1 ? "Prêmio dividido entre" : "Ganhador(a)"}: {data.pendingWinnerName}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!confirm("Reabrir a decisão? O telão volta ao normal e os avisos voltam para a fila.")) return;
                  reopenDecision(eventId).then((r) => { if (!r.success) alert(r.error); refresh(); });
                }}
                className="mt-1 text-xs font-black text-emerald-950/70 hover:text-emerald-950 underline underline-offset-2"
              >
                Decidi errado: reabrir a decisão
              </button>
            </div>
            <button 
              onClick={() => handleNextRound(currentPrize.id)}
              className="w-full md:w-auto bg-black hover:bg-slate-900 text-white px-8 py-4 rounded-xl font-black text-lg shadow-2xl flex items-center justify-center gap-2 animate-bounce"
            >
              🏁 Encerrar Rodada e Ir Pro Próximo Prêmio
            </button>
          </div>
        )}
      </div>

      {/* RODADA BÔNUS: só entre um bingo e outro */}
      <div className="max-w-[1400px] mx-auto mb-6">
        <BonusPanel
          eventId={eventId}
          bonus={data ? (data.bonus ?? null) : undefined}
          canStart={!!data && !roundStarted && !data.bingoConfirmed}
          sponsors={data?.sponsors ?? sponsors}
          onChanged={refresh}
        />
      </div>

      {/* GRID DA MESA */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-8 max-w-[1400px] mx-auto">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center justify-center bg-black/40 p-8 rounded-3xl border border-emerald-900/50 shadow-2xl backdrop-blur-sm">
            <h2 className="text-emerald-400/60 font-black uppercase tracking-widest text-sm mb-4">Sorteio da Rodada</h2>
            {currentPrize && (roundStarted ? (
              <p className="mb-6 flex items-center gap-2 text-xs font-bold text-emerald-200/70">
                <Lock size={14} /> {DRAW_MODE_LABEL[drawMode]} até o fim da rodada
              </p>
            ) : (
              <div role="group" aria-label="Modo do sorteio" className="mb-6 grid grid-cols-2 gap-1 w-full bg-black/50 border border-emerald-900/50 rounded-xl p-1">
                {(["DIGITAL", "MANUAL"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={drawMode === mode}
                    disabled={isPending}
                    onClick={() => handleChangeMode(mode)}
                    className={`py-2.5 rounded-lg text-xs font-black transition-colors disabled:opacity-50 ${drawMode === mode ? "bg-[#ca8a04] text-black" : "text-emerald-200/70 hover:text-[#fef08a]"}`}
                  >
                    {DRAW_MODE_LABEL[mode]}
                  </button>
                ))}
              </div>
            ))}
            <div className="w-56 h-56 rounded-full flex items-center justify-center relative bg-[radial-gradient(circle_at_35%_25%,_#fef08a_0%,_#eab308_25%,_#a16207_80%,_#422006_100%)] shadow-[inset_-16px_-16px_32px_rgba(0,0,0,0.6),_inset_8px_8px_16px_rgba(255,255,255,0.4),_0_20px_40px_rgba(0,0,0,0.6)] border border-[#ca8a04]/30">
              <div className={`flex flex-col items-center justify-center leading-none ${spinning ? "animate-pulse blur-[1px]" : ""}`}>
                <span className="text-3xl font-bold text-black/40 -mb-2 tracking-widest">{currentBall.letter}</span>
                <span className="text-[100px] font-black text-black drop-shadow-[0_2px_2px_rgba(255,255,255,0.3)]">{currentBall.number}</span>
              </div>
            </div>
            {isManual ? (
              <form onSubmit={handleManualBall} className="w-full mt-6 flex flex-col gap-3">
                <p className={`text-center text-xs font-bold ${previewing ? "text-amber-300" : "text-emerald-200/60"}`}>
                  {previewing ? "Confira a pedra: ainda não foi para o telão" : "Digite a pedra que saiu ou toque na grade"}
                </p>
                <input
                  ref={typedInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label="Número da pedra que saiu do globo"
                  placeholder="1 a 75"
                  maxLength={2}
                  value={typed}
                  onChange={(e) => { setTyped(e.target.value.replace(/\D/g, "")); setManualError(""); }}
                  className="w-full bg-black/50 border-2 border-emerald-900/50 rounded-2xl py-3 text-center text-3xl font-black text-[#fef08a] outline-none focus:border-[#ca8a04] placeholder:text-emerald-900"
                />
                {(manualError || (typedCheck && !typedCheck.ok)) && (
                  <p role="alert" className="text-center text-sm font-bold text-red-400">
                    {manualError || (typedCheck && !typedCheck.ok ? typedCheck.error : "")}
                  </p>
                )}
                <button type="submit" disabled={isPending || decided || !currentPrize || !typedCheck?.ok} className="w-full py-5 bg-gradient-to-b from-[#fef08a] to-[#ca8a04] text-black font-black text-xl rounded-2xl shadow-[0_10px_20px_rgba(202,138,4,0.3)] transition-all disabled:opacity-40">
                  {isPending ? "Enviando..." : typedCheck?.ok ? `Confirmar ${ballLabel(typedCheck.ball)}` : "Confirmar pedra"}
                </button>
                <button type="button" onClick={handleUndoBall} disabled={isPending || decided || lastBall === null} className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-red-900/50 text-red-300 hover:bg-red-950/40 text-xs font-bold transition-colors disabled:opacity-40">
                  <Undo2 size={16} /> {lastBall === null ? "Desfazer última pedra" : `Desfazer ${ballLabel(lastBall)}`}
                </button>
              </form>
            ) : (
            <button onClick={handleDraw} disabled={isPending || decided || drawnNumbers.length >= TOTAL_BALLS || !currentPrize} className="w-full py-5 mt-8 bg-gradient-to-b from-[#fef08a] to-[#ca8a04] text-black font-black text-xl rounded-2xl shadow-[0_10px_20px_rgba(202,138,4,0.3)] hover:scale-[1.02] transition-all disabled:opacity-40">
              {isPending ? "Girando globo..." : "🎯 Sortear Pedra"}
            </button>
            )}
            <div className="w-full pt-6 mt-4 border-t border-emerald-900/30 text-center flex flex-col gap-3">
               <span className="text-emerald-200/50 font-mono text-sm">Pedras cantadas: <strong className="text-[#fef08a] text-lg">{drawnNumbers.length}</strong> / 75</span>
               <button onClick={handleToggleBoard} className="mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-emerald-900/50 hover:bg-emerald-900/30 text-emerald-400 text-xs font-bold uppercase transition-colors">
                 {showBoard ? <Eye size={16} /> : <EyeOff size={16} className="text-amber-500" />} {showBoard ? "Ocultar Grade no Telão" : "Mostrar Grade no Telão"}
               </button>
               <button onClick={handleReset} className="text-red-400/50 hover:text-red-400 text-xs transition-colors mt-2">⚠️ Forçar reset do globo atual</button>
            </div>
          </div>

          {/* AUDITORIA MANUAL */}
          <div className="bg-black/40 p-6 rounded-3xl border border-emerald-900/50 shadow-xl backdrop-blur-sm">
             <h2 className="text-emerald-400/60 font-black uppercase tracking-widest text-sm mb-4">Auditoria de Mesa</h2>
             <form onSubmit={handleAudit} className="flex gap-2">
               <input type="text" placeholder="Código. Ex: A9B2X1" value={auditCode} onChange={(e) => setAuditCode(e.target.value.toUpperCase())} className="flex-1 w-full min-w-0 bg-black/50 border border-emerald-900/50 rounded-xl px-3 text-[#fef08a] font-mono uppercase outline-none focus:border-[#ca8a04] placeholder:text-emerald-900" maxLength={6}/>
              <button type="submit" disabled={auditLoading || !auditCode} aria-label="Buscar auditoria" title="Buscar auditoria" className="bg-emerald-800 hover:bg-emerald-700 text-white p-3 rounded-xl shrink-0"><Search size={20} /></button>
             </form>
             {auditError && <div className="mt-4 p-3 bg-red-950/50 border border-red-900/50 text-red-400 text-xs rounded-xl flex items-center gap-2"><XCircle size={16} /> {auditError}</div>}
             {auditResult && (
               <div className="mt-4 p-4 bg-black/60 rounded-xl border border-emerald-900/30">
                 <p className="text-center text-[#fef08a] font-mono text-xs mb-3 font-bold tracking-widest">CARTELA: {auditResult.shortId}</p>
                 <div className="grid grid-cols-5 gap-1">
                   {["B", "I", "N", "G", "O"].map((l) => <div key={l} className="text-center font-black text-[10px] text-emerald-500 mb-1">{l}</div>)}
                   {[0, 1, 2, 3, 4].map((rowIndex) => (
                     ["B", "I", "N", "G", "O"].map((letter) => {
                       const num = (auditResult.matrix as any)[letter][rowIndex];
                       const isCenter = letter === "N" && rowIndex === 2;
                       const isHit = drawnNumbers.includes(num);
                       return (
                         <div key={`${letter}-${rowIndex}`} className={`aspect-square flex items-center justify-center text-[11px] font-bold rounded-md border ${isCenter ? "bg-[#ca8a04] text-black border-[#ca8a04]" : isHit ? "bg-emerald-600 text-white border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" : "bg-black/50 text-emerald-900 border-emerald-900/30"}`}>
                           {isCenter ? "⭐" : num}
                         </div>
                       );
                     })
                   ))}
                 </div>
               </div>
             )}
          </div>
        </div>

        {/* COLUNA CENTRAL: patrocinador (acima) + grade de pedras */}
        <div className="xl:col-span-2 flex flex-col gap-6">
        {/* PATROCINADOR: o que está no ar e o que vem na PRÓXIMA pedra (lado a lado, na ordem do tempo) */}
        <div className="bg-black/40 p-5 rounded-3xl border border-emerald-900/50 shadow-xl backdrop-blur-sm">
          <h2 className="text-emerald-400/60 font-black uppercase tracking-widest text-sm mb-4">Patrocinador da Pedra</h2>
          {sponsorCount === 0 ? (
            <p className="text-center text-emerald-900/70 text-xs py-3">Nenhum patrocinador cadastrado neste evento.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SponsorRow label="No ar agora" sponsor={currentSponsor} />
              <SponsorRow label="Próxima pedra — anuncie antes de sortear" sponsor={nextSponsor} highlight />
            </div>
          )}
        </div>

        {/* PAINEL GERAL */}
        <div className="bg-black/40 p-6 md:p-8 rounded-3xl border border-emerald-900/50 shadow-2xl backdrop-blur-sm h-fit">
          <div className="flex flex-col gap-4">
            {board.map((row) => (
              <div key={row.letter} className="flex items-center gap-2 md:gap-4">
                <div className="w-10 h-10 md:w-14 md:h-14 shrink-0 bg-gradient-to-br from-[#fef08a] to-[#ca8a04] text-black rounded-xl flex items-center justify-center text-xl md:text-3xl font-black border border-yellow-200/50">{row.letter}</div>
                <div className="flex-1 grid grid-cols-5 sm:grid-cols-15 gap-1 md:gap-2">
                  {Array.from({ length: 15 }, (_, i) => i + row.range[0]).map((num) => {
                    const isDrawn = drawnNumbers.includes(num);
                    // Globo manual: tocar na grade SELECIONA a pedra; ela só vai para o telão no Confirmar.
                    if (isManual && !isDrawn) {
                      const isPicked = typed !== "" && Number(typed) === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          aria-pressed={isPicked}
                          disabled={isPending || decided}
                          onClick={() => { setTyped(isPicked ? "" : String(num)); setManualError(""); }}
                          className={`h-10 md:h-14 rounded-lg flex items-center justify-center text-sm md:text-lg font-bold border transition-colors disabled:cursor-not-allowed ${isPicked ? "bg-amber-300/20 text-amber-200 border-amber-300 border-2" : "bg-black/40 text-emerald-300/70 border-emerald-800/60 hover:border-[#ca8a04] hover:text-[#fef08a]"}`}
                        >
                          {num}
                        </button>
                      );
                    }
                    return <div key={num} className={`h-10 md:h-14 rounded-lg flex items-center justify-center text-sm md:text-lg font-bold border ${isDrawn ? "bg-gradient-to-b from-[#fef08a] to-[#ca8a04] text-black scale-105 border-yellow-200/50 shadow-[0_0_15px_rgba(202,138,4,0.4)]" : "bg-black/40 text-emerald-900 border-emerald-900/30"}`}>{num}</div>;
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>

        {/* RANKING */}
        <div className="bg-black/40 p-6 rounded-3xl border border-emerald-900/50 shadow-xl backdrop-blur-sm h-fit">
          <h2 className="text-emerald-400/60 font-black uppercase tracking-widest text-sm mb-6 flex items-center gap-2">
            <Trophy size={18} className="text-[#ca8a04]" /> Na Cara do Gol
            {currentPrize && (
              <span className="text-[10px] font-bold text-emerald-300/50 normal-case tracking-normal">
                ({isQuinaRound ? "quina" : "cartela cheia"})
              </span>
            )}
          </h2>
          <div className="flex flex-col gap-3">
            {!cards.length ? (
              <div className="text-center text-emerald-900 text-xs py-4">Sincronizando banco...</div>
            ) : ranking.length === 0 ? (
              <div className="text-center text-emerald-900/50 text-xs py-4 border border-emerald-900/30 rounded-xl bg-black/30">Nenhuma cartela perto de {isQuinaRound ? "bater a quina" : "fechar a cartela"} ainda.</div>
            ) : (
              ranking.map((r, idx) => (
                <div key={r.shortId} className={`flex justify-between items-center p-4 rounded-xl border transition-all ${r.remaining === 0 ? "bg-emerald-900/50 border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "bg-black/50 border-emerald-900/30"}`}>
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-900 font-black text-lg w-4">{idx + 1}º</span>
                    <span className="font-mono font-bold text-[#fef08a] tracking-wider text-lg">{r.shortId}</span>
                  </div>
                  {r.remaining === 0 ? <span className="bg-emerald-500 text-black text-xs font-black px-3 py-1 rounded animate-pulse shadow-lg uppercase tracking-widest">Bateu!</span> : <span className="text-emerald-400 text-xs font-bold uppercase tracking-wider">Falta {r.remaining}</span>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
