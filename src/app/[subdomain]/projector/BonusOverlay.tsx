// src/app/[subdomain]/projector/BonusOverlay.tsx
"use client";

import { useEffect } from "react";
import confetti from "canvas-confetti";
import { Gift } from "lucide-react";
import { bonusFilterLabel } from "@/lib/bonusRules";
import { useBonusReveal, type BonusView } from "@/components/bonus/useBonusReveal";

// RODADA BÔNUS no telão: cobre a mesa enquanto está no ar. Tamanhos em vh/vw para caber em qualquer projetor.
export default function BonusOverlay({ bonus }: { bonus: BonusView | null | undefined }) {
  const { pick, revealed, spinning, face } = useBonusReveal(bonus);
  const won = pick?.status === "WINNER";
  const absent = pick?.status === "ABSENT";

  useEffect(() => {
    if (!won) return;
    const burst = () => confetti({ particleCount: 90, spread: 110, startVelocity: 45, zIndex: 200, origin: { x: Math.random(), y: 0.35 } });
    burst();
    const interval = setInterval(burst, 600);
    const stop = setTimeout(() => clearInterval(interval), 5000);
    return () => {
      clearInterval(interval);
      clearTimeout(stop);
    };
  }, [won, pick?.id]);

  if (!bonus) return null;

  const message = won
    ? "Parabéns!"
    : absent
      ? "Não apareceu. Vem aí outra cartela!"
      : revealed
        ? "Esta cartela é sua? Venha até o palco!"
        : spinning
          ? "Sorteando…"
          : "Separe a sua cartela: o sorteio já vai começar";

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-between text-center px-[4vw] py-[4vh] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#4c1d95] via-[#1e0b3f] to-black">
      <div className="max-w-full">
        <p className="flex items-center justify-center gap-4 font-black uppercase tracking-[0.3em] text-[#fef08a]" style={{ fontSize: "clamp(20px, 4.5vh, 48px)" }}>
          <Gift style={{ width: "5vh", height: "5vh" }} /> Rodada bônus
        </p>
        <p className="mt-[1vh] font-black text-white leading-tight line-clamp-2" style={{ fontSize: "clamp(28px, 7vh, 76px)" }}>
          {bonus.prizeName}
        </p>
      </div>

      <div className="w-full">
        <div
          className={`mx-auto w-fit max-w-full rounded-[4vh] border-4 px-[4vw] py-[2vh] font-mono font-black tracking-[0.12em] leading-none transition-colors duration-300 ${
            absent
              ? "border-violet-700 text-violet-500 line-through"
              : revealed
                ? "border-[#fef08a] bg-[#fef08a] text-black"
                : "border-violet-400/60 bg-black/40 text-violet-200"
          }`}
          style={{ fontSize: "min(19vh, 13vw)" }}
        >
          {pick ? (revealed ? pick.card : face) : "??????"}
        </div>

        {won && (
          <p className="mt-[3vh] font-black text-white leading-tight line-clamp-2" style={{ fontSize: "clamp(32px, 9vh, 104px)" }}>
            {pick.winnerName}
          </p>
        )}
        <p className="mt-[2.5vh] font-bold text-violet-200" style={{ fontSize: "clamp(18px, 4vh, 44px)" }}>{message}</p>
        <p className="mt-[1vh] text-violet-300/80" style={{ fontSize: "clamp(12px, 2.2vh, 22px)" }}>
          {bonusFilterLabel(bonus.cardFilter)}
          {pick && ` • ${pick.eligibleCount} ${pick.eligibleCount === 1 ? "cartela paga concorreu" : "cartelas pagas concorreram"}`}
        </p>
      </div>

      <div className="flex items-center justify-center gap-6" style={{ minHeight: "12vh" }}>
        {bonus.sponsor && (
          <>
            <p className="font-bold uppercase tracking-[0.25em] text-violet-300" style={{ fontSize: "clamp(12px, 2vh, 20px)" }}>Oferecido por</p>
            {bonus.sponsor.logoUrl && <img src={bonus.sponsor.logoUrl} alt="" className="object-contain" style={{ maxHeight: "12vh", maxWidth: "24vw" }} />}
            <p className="font-black text-white" style={{ fontSize: "clamp(20px, 5vh, 52px)" }}>{bonus.sponsor.name}</p>
          </>
        )}
      </div>
    </div>
  );
}
