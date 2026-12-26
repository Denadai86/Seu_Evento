// src/app/[subdomain]/layout.tsx
import type { Metadata } from "next";
import prisma from "@/lib/prisma";
import { notFound } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { auth } from "@/lib/auth";
import WelcomeGuide from "@/components/manual/WelcomeGuide";
import { getManualViewer } from "@/lib/manual/viewer";
import { ROLE_LABEL } from "@/lib/manual/roles";
import { headers } from "next/headers";
import { siteConfig } from "@/config/site";
import { plans } from "@/config/plans";
import { appOrigin } from "@/lib/demo";
import DemoShell from "@/components/demo/DemoShell";

interface Props {
  children: React.ReactNode;
  params: Promise<{ subdomain: string }>;
}

// O ambiente de cada cliente (venda, caixa, telão, verificador) não é conteúdo público: nunca vai para o Google.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function SubdomainLayout({ children, params }: Props) {
  const { subdomain } = await params;

  // 🔍 Puxa os dados reais de licença do inquilino
  const tenant = await prisma.tenant.findUnique({
    where: { subdomain },
    select: { id: true, active: true, expiresAt: true, name: true, isDemo: true }
  });

  // Se o subdomínio digitado não existir no banco de dados, joga erro 404 graciosamente
  if (!tenant) notFound();

  // 🧠 Validação matemática do contrato: hoje passou da data de expiração?
  const isExpired = tenant.expiresAt && new Date() > new Date(tenant.expiresAt);

  const siteUrl = tenant.isDemo ? appOrigin((await headers()).get("host"), siteConfig.rootDomain) : "";

  // Demonstração vencida: convida a testar de novo ou contratar (não é um cliente com licença vencida).
  if (tenant.isDemo && isExpired) {
    return (
      <div className="min-h-screen bg-[#0b0f14] flex items-center justify-center text-center p-6 font-sans">
        <div className="max-w-md">
          <h1 className="text-3xl font-black text-white">Sua demonstração terminou</h1>
          <p className="mt-3 text-slate-300">Ela dura 2 horas. Você pode abrir outra ou levar o Seu Evento para a sua festa.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <a href={`${siteUrl}/demo`} className="flex-1 rounded-xl border border-slate-600 px-4 py-3.5 font-bold text-white hover:bg-slate-800">Testar de novo</a>
            <a href={`${siteUrl}/cadastro`} className="flex-1 rounded-xl bg-orange-500 px-4 py-3.5 font-black text-black hover:bg-orange-400">Quero no meu evento</a>
          </div>
        </div>
      </div>
    );
  }

  // 🛑 Se o cliente foi suspenso manualmente OU o contrato expirou de vez
  if (!tenant.active || isExpired) {
    return (
      <div className="min-h-screen bg-[#0b0f14] flex flex-col items-center justify-center text-center p-6 font-sans">
        <div className="bg-[#111827] border border-red-500/20 p-8 rounded-3xl shadow-2xl max-w-md w-full flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center text-red-500 mb-6">
            <ShieldAlert size={36} />
          </div>
          
          <h1 className="text-2xl font-black text-white mb-2">Acesso Indisponível</h1>
          <p className="text-slate-400 text-sm leading-relaxed mb-6">
            {isExpired 
              ? `O período contratado para a licença do "${tenant.name}" (incluindo a semana adicional para auditoria de relatórios) foi encerrado.` 
              : `O ambiente do "${tenant.name}" encontra-se temporariamente suspenso pela administração comercial.`}
          </p>

          <div className="w-full h-px bg-slate-800 my-2" />
          
          <p className="text-xs text-slate-500 mt-4">
            Para reativação, renovação de plano ou dúvidas sobre dados financeiros, entre em contato com o suporte da plataforma.
          </p>
        </div>
      </div>
    );
  }

  // Primeiro acesso: avisa UMA vez que existe a Central de Ajuda (o suporte da plataforma não precisa).
  let welcome: { firstName: string; roleLabels: string[] } | null = null;
  const session = await auth();
  if (session?.user?.id && session.user.role !== "SUPER_ADMIN") {
    const me = await prisma.user.findUnique({ where: { id: session.user.id }, select: { manualSeenAt: true } });
    if (me && !me.manualSeenAt) {
      const viewer = await getManualViewer();
      if (viewer) {
        welcome = { firstName: viewer.firstName, roleLabels: viewer.isAdmin ? [ROLE_LABEL.admin] : viewer.roles.map((r) => ROLE_LABEL[r]) };
      }
    }
  }

  if (tenant.isDemo && tenant.expiresAt) {
    const event = await prisma.event.findFirst({ where: { tenantId: tenant.id }, select: { id: true } });
    return (
      <>
        <DemoShell expiresAt={tenant.expiresAt.toISOString()} eventId={event?.id ?? null} salesUrl={`${siteUrl}/cadastro`} priceFrom={plans[0].price} />
        {children}
      </>
    );
  }

  // Se a licença estiver 100% regularizada, deixa o cliente passar para as páginas internas
  return (
    <>
      {children}
      {welcome && <WelcomeGuide firstName={welcome.firstName} roleLabels={welcome.roleLabels} />}
    </>
  );
}
