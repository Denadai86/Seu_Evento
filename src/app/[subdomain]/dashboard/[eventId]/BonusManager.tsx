// src/app/[subdomain]/dashboard/[eventId]/BonusManager.tsx
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { createBonus, deleteBonus } from "@/actions/bonus";
import { bonusFilterLabel } from "@/lib/bonusRules";
import type { CardType } from "@/lib/cardPricing";

export type BonusItem = {
  id: string;
  prizeName: string;
  cardFilter: CardType | null;
  status: "PLANNED" | "LIVE" | "DONE";
  sponsorName: string | null;
  winnerName: string | null;
  winnerCard: string | null;
};

const FIELD = "w-full min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm focus:ring-2 focus:ring-violet-500";

export default function BonusManager({ eventId, items, sponsors }: { eventId: string; items: BonusItem[]; sponsors: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [prizeName, setPrizeName] = useState("");
  const [sponsorId, setSponsorId] = useState("");
  const [filter, setFilter] = useState<"" | CardType>("");
  const [error, setError] = useState("");

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createBonus(eventId, { prizeName, sponsorId: sponsorId || null, cardFilter: filter || null });
      setError(res.success ? "" : res.error);
      if (res.success) {
        setPrizeName("");
        setSponsorId("");
        router.refresh();
      }
    });
  };

  const remove = (id: string) => {
    if (!confirm("Remover este bônus?")) return;
    startTransition(async () => {
      const res = await deleteBonus(eventId, id);
      setError(res.success ? "" : res.error);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <form onSubmit={add} className="shrink-0 space-y-2 mb-4">
        <input aria-label="Prêmio do bônus" placeholder="Prêmio (ex.: cesta básica)" value={prizeName} maxLength={80} onChange={(e) => setPrizeName(e.target.value)} className={FIELD} />
        <select aria-label="Patrocinador do bônus" value={sponsorId} onChange={(e) => setSponsorId(e.target.value)} className={FIELD}>
          <option value="">Sem patrocinador</option>
          {sponsors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <div className="flex gap-2">
          <select aria-label="Quem concorre" value={filter} onChange={(e) => setFilter(e.target.value as "" | CardType)} className={FIELD}>
            <option value="">{bonusFilterLabel(null)}</option>
            <option value="QUINA">{bonusFilterLabel("QUINA")}</option>
            <option value="FULL_HOUSE">{bonusFilterLabel("FULL_HOUSE")}</option>
          </select>
          <button type="submit" disabled={pending || !prizeName.trim()} className="shrink-0 flex items-center gap-1 bg-violet-600 hover:bg-violet-500 text-white px-4 rounded-xl text-sm font-bold disabled:opacity-50">
            <Plus size={16} /> Add
          </button>
        </div>
        {error && <p role="alert" className="text-xs font-bold text-red-400">{error}</p>}
      </form>

      <ul className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
        {items.length === 0 && <li className="text-sm text-slate-500">Nenhum bônus programado. É opcional: o locutor também pode encaixar um na hora.</li>}
        {items.map((b) => (
          <li key={b.id} className="flex items-center gap-2 bg-black/20 border border-slate-800 rounded-xl px-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white break-words">{b.prizeName}</p>
              <p className="text-xs text-slate-400">
                {b.status === "DONE"
                  ? b.winnerName ? `Ganhou: ${b.winnerName} (${b.winnerCard})` : "Encerrado sem ganhador"
                  : b.status === "LIVE" ? "No telão agora" : bonusFilterLabel(b.cardFilter)}
                {b.sponsorName && ` • ${b.sponsorName}`}
              </p>
            </div>
            {b.status === "PLANNED" && (
              <button type="button" aria-label={`Remover bônus ${b.prizeName}`} disabled={pending} onClick={() => remove(b.id)} className="shrink-0 p-2 text-slate-500 hover:text-red-500 disabled:opacity-50">
                <Trash2 size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
