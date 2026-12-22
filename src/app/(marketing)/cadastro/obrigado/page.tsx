// src/app/(marketing)/cadastro/obrigado/page.tsx
//
// Para onde o Mercado Pago devolve o cliente. Esta página só MOSTRA o andamento: quem libera o acesso
// é o webhook. Não mostra e-mail nem dados da pessoa, apenas o endereço escolhido.

import type { Metadata } from "next";
import Navbar from "@/components/marketing/Navbar";
import prisma from "@/lib/prisma";
import { siteConfig, whatsappLink } from "@/config/site";
import RefreshEvery from "./RefreshEvery";

export const metadata: Metadata = {
  title: "Pagamento",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// Troque para true quando o e-mail com o link de criar senha estiver funcionando (passo 5).
const EMAIL_ENABLED = false;

export default async function ObrigadoPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams;
  const signup =
    ref && /^[a-z0-9]{20,40}$/i.test(ref)
      ? await prisma.signup.findUnique({ where: { id: ref }, select: { status: true, subdomain: true } })
      : null;

  const address = signup ? `${signup.subdomain}.${siteConfig.rootDomain}` : null;
  const help = whatsappLink("Olá! Fiz a contratação do Seu Evento e preciso de ajuda.");

  return (
    <main className="bg-[#091510] text-white min-h-screen">
      <Navbar />
      <div className="max-w-xl mx-auto px-6 pt-32 pb-20 text-center">
        {signup?.status === "PAID" && (
          <>
            <div className="text-6xl">🎉</div>
            <h1 className="mt-6 text-3xl font-black">Pagamento confirmado!</h1>
            <p className="mt-4 text-zinc-300">
              Seu sistema: <strong className="text-yellow-400">{address}</strong>
            </p>
            <p className="mt-4 text-zinc-400">
              {EMAIL_ENABLED
                ? "Em instantes você recebe um e-mail com o link para criar a sua senha. Confira também a caixa de spam."
                : "Nossa equipe envia o seu acesso pelo WhatsApp em instantes."}
            </p>
            <a href={help} target="_blank" rel="noopener noreferrer" className="mt-8 inline-block border border-white/15 hover:bg-white/5 transition px-6 py-3 rounded-xl font-bold">
              💬 Falar no WhatsApp
            </a>
          </>
        )}

        {signup?.status === "PENDING_PAYMENT" && (
          <>
            <RefreshEvery />
            <div className="text-6xl">⏳</div>
            <h1 className="mt-6 text-3xl font-black">Aguardando a confirmação</h1>
            <p className="mt-4 text-zinc-400">
              Assim que o Mercado Pago confirmar o pagamento, esta página atualiza sozinha. No Pix, costuma levar alguns segundos.
            </p>
            <p className="mt-4 text-sm text-zinc-500">Seu endereço <strong>{address}</strong> está reservado.</p>
          </>
        )}

        {(!signup || signup.status === "EXPIRED" || signup.status === "REFUNDED") && (
          <>
            <div className="text-6xl">🤔</div>
            <h1 className="mt-6 text-3xl font-black">Não encontramos um pagamento ativo</h1>
            <p className="mt-4 text-zinc-400">
              O pedido pode ter expirado ou o link está incorreto. Você pode contratar de novo ou falar com a gente.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <a href="/cadastro" className="bg-orange-500 hover:bg-orange-600 transition px-6 py-3 rounded-xl font-bold">Contratar</a>
              <a href={help} target="_blank" rel="noopener noreferrer" className="border border-white/15 hover:bg-white/5 transition px-6 py-3 rounded-xl font-bold">💬 WhatsApp</a>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
