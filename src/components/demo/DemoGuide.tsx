// src/components/demo/DemoGuide.tsx
"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { MonitorPlay, ScanLine } from "lucide-react";
import { getEventCards } from "@/actions/bingo";
import { guideStep, type GuideState } from "@/lib/demoGuide";

const fetcher = (url: string) => fetch(url).then((r) => r.json());
const ACTION = "inline-flex items-center gap-2 rounded-xl border border-amber-400/60 px-4 py-2 text-sm font-bold text-amber-100 hover:bg-amber-500/15";

// "O que eu faço agora?" na mesa do locutor. Usa a MESMA consulta da mesa (mesma chave do SWR): não pesa a mais.
export default function DemoGuide({ eventId }: { eventId: string }) {
  const { data } = useSWR(`/api/bingo/state?eventId=${eventId}`, fetcher, { refreshInterval: 1500 });
  const [cards, setCards] = useState<GuideState["cards"]>([]);

  useEffect(() => {
    getEventCards(eventId).then((r) => setCards(r.cards as unknown as GuideState["cards"])).catch(console.error);
  }, [eventId]);

  if (!data?.drawnNumbers || cards.length === 0) return null;

  const step = guideStep({
    drawnNumbers: data.drawnNumbers,
    bingoConfirmed: !!data.bingoConfirmed,
    hasPendingClaim: (data.claims ?? []).some((c: { status: string }) => c.status === "PENDING"),
    bonus: data.bonus ? { pickStatus: data.bonus.pick?.status ?? null } : null,
    round: data.currentPrize ? { order: data.currentPrize.order, drawMode: data.currentPrize.drawMode } : null,
    cards,
  });

  return (
    <div className="max-w-[1400px] mx-auto mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-amber-500/20 pt-3">
      <p aria-live="polite" className="flex-1 basis-72 text-base font-bold leading-snug text-white">{step.text}</p>
      <div className="flex flex-wrap gap-2">
        {step.verifyCode && (
          <a href={`/verify?event=${eventId}&id=${step.verifyCode}`} target="demo-fiscal" className={`${ACTION} bg-amber-500/20`}><ScanLine size={16} /> Conferir {step.verifyCode}</a>
        )}
        {step.showReport && (
          <a href={`/dashboard/${eventId}/patrocinadores`} target="demo-relatorio" className={ACTION}>Ver relatório dos patrocinadores</a>
        )}
        <a href={`/projector?event=${eventId}`} target="demo-telao" className={ACTION}><MonitorPlay size={16} /> Abrir telão</a>
      </div>
    </div>
  );
}
