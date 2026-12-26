// src/components/demo/DemoShell.tsx
"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { Check, Lock, RotateCcw } from "lucide-react";
import { restartDemo } from "@/actions/demo";
import { DEMO_FEATURES, HREF_LOCKS, isDemoFeature, lockForPath, type DemoFeatureKey } from "@/lib/demoLocks";
import DemoGuide from "./DemoGuide";

// Só existe na demonstração pública (o layout do subdomínio decide). Coloca a faixa "Demonstração" e os cadeados.
//
// Os botões trancados são os BOTÕES REAIS da tela. Aqui interceptamos o clique antes de ele chegar ao botão e
// abrimos a explicação. Isso é só a experiência: quem impede de verdade é o servidor (requireOrgAdmin e afins).

const CONTROLS = "a, button, input, select, textarea, [role=button]";

/** Qual cadeado vale para o elemento clicado, se houver. */
function lockOf(target: EventTarget | null): DemoFeatureKey | null {
  if (!(target instanceof Element) || target.closest("[data-demo-ui]")) return null;
  const link = target.closest("a[href]");
  if (link instanceof HTMLAnchorElement && link.origin === window.location.origin) {
    const byHref = lockForPath(link.pathname);
    if (byHref) return byHref;
  }
  const key = target.closest("[data-demo-lock]")?.getAttribute("data-demo-lock");
  return isDemoFeature(key) ? key : null;
}

const LOCKED = ["[data-demo-lock] :is(a, button)", "button[data-demo-lock]", ...HREF_LOCKS.map(([end]) => `a[href$="${end}"]`)];
const BADGE_CSS = `
:is(${LOCKED.join(", ")}):not([data-demo-ui] *)::before { content: "🔒"; margin-right: .4em; font-size: .85em; }
[data-demo-lock] { cursor: pointer; }
[data-demo-lock] :disabled { pointer-events: none; }
`;

function useMinutesLeft(expiresAt: string) {
  const [minutes, setMinutes] = useState<number | null>(null); // null até montar: servidor e navegador têm relógios diferentes
  useEffect(() => {
    const tick = () => {
      const left = new Date(expiresAt).getTime() - Date.now();
      if (left <= 0) window.location.reload(); // o servidor mostra a tela de fim
      setMinutes(Math.max(1, Math.ceil(left / 60_000)));
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [expiresAt]);
  return minutes;
}

export default function DemoShell({ expiresAt, eventId, salesUrl, priceFrom }: { expiresAt: string; eventId: string | null; salesUrl: string; priceFrom: number }) {
  const pathname = usePathname() ?? "";
  const minutes = useMinutesLeft(expiresAt);
  const dialog = useRef<HTMLDialogElement>(null);
  const [feature, setFeature] = useState<DemoFeatureKey>("cartelas");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const open = (key: DemoFeatureKey) => {
      setFeature(key);
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    // `window` + captura: roda antes dos cliques do React, dos links do Next e do arrastar das rodadas.
    const onClick = (e: MouseEvent) => {
      const key = lockOf(e.target);
      if (!key) return;
      stop(e);
      open(key);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (lockOf(e.target)) e.stopImmediatePropagation();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (lockOf(e.target) && (e.target as Element).closest(CONTROLS)) e.preventDefault(); // não abre a lista do <select>
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (["Tab", "Shift", "Escape", "Control", "Alt", "Meta"].includes(e.key) || e.ctrlKey || e.metaKey) return;
      const key = lockOf(e.target);
      if (!key || !(e.target as Element).closest(CONTROLS)) return;
      stop(e);
      open(key);
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("keydown", onKeyDown, true);

    // Quem digitou o endereço de uma tela trancada foi trazido para cá pelo proxy: explica o que ela faz.
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("cadeado");
    const first = setTimeout(() => {
      if (!isDemoFeature(wanted)) return;
      open(wanted);
      window.history.replaceState(null, "", window.location.pathname);
    }, 0);
    return () => {
      clearTimeout(first);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  const restart = () => {
    if (!confirm("Recomeçar a demonstração? A mesa volta ao início.")) return;
    startTransition(async () => {
      const res = await restartDemo();
      if (res.success) window.location.assign("/live");
      else alert(res.error);
    });
  };

  if (pathname.endsWith("/projector")) {
    return (
      <p data-demo-ui className="fixed left-3 top-3 z-[60] rounded-full bg-black/70 px-4 py-1.5 text-sm font-bold text-amber-200 pointer-events-none">
        Demonstração • dados fictícios
      </p>
    );
  }

  const info = DEMO_FEATURES[feature];
  const onTable = pathname.endsWith("/live");

  return (
    <>
      <style>{BADGE_CSS}</style>
      <div data-demo-ui className={`${onTable ? "md:sticky md:top-0" : ""} relative z-[60] bg-[#1c1403] border-b border-amber-500/40 px-4 py-3 text-amber-50`}>
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="text-sm">
            <strong className="text-amber-300">Demonstração</strong> com dados fictícios
            {minutes !== null && <span className="text-amber-100/70"> • termina em {minutes >= 60 ? `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`}</span>}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-bold">
            {!onTable && <a href="/live" className="underline underline-offset-4 hover:text-white">Mesa do locutor</a>}
            {eventId && !pathname.includes("/dashboard/") && <a href={`/dashboard/${eventId}`} className="underline underline-offset-4 hover:text-white">Painel do organizador</a>}
            <button type="button" onClick={restart} disabled={pending} className="flex items-center gap-1.5 underline underline-offset-4 hover:text-white disabled:opacity-50">
              <RotateCcw size={14} /> {pending ? "Recomeçando…" : "Recomeçar"}
            </button>
            <a href={salesUrl} target="_blank" rel="noopener" className="rounded-xl bg-orange-500 px-4 py-2 text-black hover:bg-orange-400">Quero no meu evento</a>
          </div>
        </div>
        {onTable && eventId && <DemoGuide eventId={eventId} />}
      </div>

      <dialog
        ref={dialog}
        data-demo-ui
        aria-labelledby="demo-lock-title"
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="m-auto w-[min(92vw,30rem)] max-h-[90dvh] overflow-y-auto rounded-3xl border border-amber-500/40 bg-[#111827] p-0 text-slate-200 shadow-2xl backdrop:bg-black/75"
      >
        <div className="p-7">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-300"><Lock size={16} /> Fechado na demonstração</p>
          <h2 id="demo-lock-title" className="mt-3 text-2xl font-black leading-tight text-white">{info.title}</h2>
          <p className="mt-3 leading-relaxed">{info.what}</p>
          <ul className="mt-4 space-y-2.5">
            {info.points.map((point) => (
              <li key={point} className="flex gap-2.5 text-sm leading-relaxed text-slate-300"><Check size={18} className="mt-0.5 shrink-0 text-emerald-400" /> {point}</li>
            ))}
          </ul>
          <div className="mt-7 flex flex-col-reverse sm:flex-row gap-3">
            <button type="button" autoFocus onClick={() => dialog.current?.close()} className="flex-1 rounded-xl border border-slate-600 px-4 py-3.5 font-bold text-white hover:bg-slate-800">
              Voltar à demonstração
            </button>
            <a href={salesUrl} target="_blank" rel="noopener" className="flex-1 rounded-xl bg-orange-500 px-4 py-3.5 text-center font-black text-black hover:bg-orange-400">
              Quero no meu evento
            </a>
          </div>
          <p className="mt-3 text-center text-xs text-slate-400">A partir de R$ {priceFrom} por evento. Abre em outra aba: sua demonstração continua aqui.</p>
        </div>
      </dialog>
    </>
  );
}
