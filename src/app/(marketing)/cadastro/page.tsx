// src/app/(marketing)/cadastro/page.tsx
//
// Contratação online: escolher o plano, preencher os dados e seguir para o pagamento (Mercado Pago).

import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Navbar from "@/components/marketing/Navbar";
import Footer from "@/components/marketing/Footer";
import { plans } from "@/config/plans";
import { siteConfig } from "@/config/site";
import CadastroForm from "./CadastroForm";

export const metadata: Metadata = pageMetadata({
  title: "Contratar",
  description: "Contrate o Seu Evento online: escolha o plano, pague por Pix ou cartão e receba o acesso.",
  path: "/cadastro",
  siteName: "Seu Evento",
});

export default async function CadastroPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const { plano } = await searchParams;
  const options = plans.map((p) => ({ id: p.id, name: p.name, price: p.price, features: p.features }));
  // O plano da URL só vale se existir; senão, o plano em destaque.
  const initialPlan = options.some((p) => p.id === plano) ? (plano as string) : (plans.find((p) => p.featured)?.id ?? options[0].id);

  return (
    <main className="bg-[#091510] text-white min-h-screen">
      <Navbar />
      <div className="max-w-3xl mx-auto px-6 pt-28 pb-20">
        <h1 className="text-4xl font-black">Contratar o {siteConfig.name}</h1>
        <p className="mt-3 text-zinc-400">Leva uns 2 minutos. Depois do pagamento o seu sistema fica pronto.</p>
        <div className="mt-10">
          <CadastroForm plans={options} initialPlan={initialPlan} rootDomain={siteConfig.rootDomain} />
        </div>
      </div>
      <Footer />
    </main>
  );
}
