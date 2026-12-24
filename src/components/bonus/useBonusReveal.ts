// src/components/bonus/useBonusReveal.ts
"use client";

import { useEffect, useRef, useState } from "react";
import { BONUS_SPIN_MS } from "@/lib/bonusRules";

export type BonusPickView = {
  id: string;
  card: string;
  status: "PENDING" | "WINNER" | "ABSENT";
  winnerName: string | null;
  eligibleCount: number;
  seller?: string | null; // só para a equipe
};

export type BonusView = {
  id: string;
  prizeName: string;
  cardFilter: "QUINA" | "FULL_HOUSE" | null;
  sponsor: { id: string; name: string; logoUrl: string | null } | null;
  pick: BonusPickView | null;
};

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
// Só efeito visual do suspense: a cartela já foi sorteada no servidor.
const fakeCode = () => Array.from({ length: 6 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join("");

/**
 * Suspense do sorteio, igual no telão e na mesa. `bonus` undefined = ainda carregando: o que já estava sorteado
 * quando a tela abriu (ou recarregou) aparece direto, sem repetir a animação.
 */
export function useBonusReveal(bonus: BonusView | null | undefined) {
  const pick = bonus?.pick ?? null;
  const pickId = pick?.id ?? null;
  const loaded = bonus !== undefined;
  const firstLoad = useRef(true);
  const [shownId, setShownId] = useState<string | null>(null);
  const [face, setFace] = useState("······");

  useEffect(() => {
    if (!loaded) return;
    const skip = firstLoad.current;
    firstLoad.current = false;
    if (!pickId) return;
    const spin = skip ? undefined : setInterval(() => setFace(fakeCode()), 70);
    const reveal = setTimeout(() => {
      clearInterval(spin);
      setShownId(pickId);
    }, skip ? 0 : BONUS_SPIN_MS);
    return () => {
      clearInterval(spin);
      clearTimeout(reveal);
    };
  }, [loaded, pickId]);

  const revealed = !!pick && (shownId === pick.id || pick.status !== "PENDING");
  return { pick, revealed, spinning: !!pick && !revealed, face };
}
