// src/app/(marketing)/demo/page.tsx
//
// Porta de entrada da demonstração pública. Só o CLIQUE cria a demonstração: abrir a página (ou a prévia do link
// no WhatsApp, ou o robô do Google) não cria nada.

import type { Metadata } from "next";
import Navbar from "@/components/marketing/Navbar";
import Footer from "@/components/marketing/Footer";
import StartDemoButton from "@/components/demo/StartDemoButton";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/seo";
import { auth } from "@/lib/auth";
import { isDemoSubdomain } from "@/lib/demo";

export const metadata: Metadata = pageMetadata({
  title: "Teste grátis, sem cadastro",
  description: "Teste o Seu Evento no navegador em 3 minutos: conduza o sorteio, veja o telão, confira o ganhador e abra o relatório dos patrocinadores.",
  path: "/demo",
  siteName: siteConfig.name,
});

const STEPS = [
  ["Conduza o sorteio", "Você entra na mesa do locutor com uma rodada quase no fim. Abra o telão em outra janela e sorteie."],
  ["Confira o ganhador", "Faça o papel do fiscal: confira a cartela, avise o locutor e solte a festa no telão."],
  ["Veja o resultado", "Faça uma rodada bônus e abra o relatório que você entregaria a cada patrocinador."],
] as const;

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ fim?: string }> }) {
  const { fim } = await searchParams;
  const session = await auth();
  const account = session?.user?.id && !isDemoSubdomain(session.user.subdomain) ? session.user.name || "sua conta" : null;

  return (
    <main className="bg-[#091510] text-white min-h-screen">
      <Navbar />
      <div className="max-w-3xl mx-auto px-6 pt-32 pb-24">
        {fim && <p className="mb-8 rounded-2xl border border-yellow-400/30 bg-yellow-400/10 px-5 py-4 font-bold text-yellow-200">Aquela demonstração terminou. Você pode abrir outra agora mesmo.</p>}
        <h1 className="text-4xl lg:text-5xl font-black leading-tight">Teste o {siteConfig.name} agora</h1>
        <p className="mt-5 text-lg text-zinc-300 leading-relaxed">Sem cadastro e sem instalar nada. Leva uns 3 minutos, e a demonstração é só sua: ninguém mais vê o que você fizer.</p>

        <ol className="mt-10 space-y-6">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-5">
              <span className="shrink-0 w-10 h-10 rounded-full bg-yellow-400 text-black font-black flex items-center justify-center">{i + 1}</span>
              <div>
                <h2 className="text-xl font-black">{title}</h2>
                <p className="mt-1 text-zinc-400 leading-relaxed">{text}</p>
              </div>
            </li>
          ))}
        </ol>

        {account && (
          <p className="mt-10 rounded-2xl border border-yellow-400/30 bg-yellow-400/10 px-5 py-4 text-yellow-100">
            Você está na conta <strong>{account}</strong>. Ao abrir a demonstração, essa conta sai deste navegador. Nada dela é alterado: depois é só entrar de novo.
          </p>
        )}
        <div className="mt-10"><StartDemoButton label={account ? "Sair da conta e testar" : "Começar a demonstração"} /></div>
        <p className="mt-5 text-sm text-zinc-400">São 10 cartelas e patrocinadores fictícios. A demonstração dura 2 horas.</p>
      </div>
      <Footer />
    </main>
  );
}
