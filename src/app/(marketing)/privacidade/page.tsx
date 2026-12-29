// src/app/(marketing)/privacidade/page.tsx
import { pageMetadata } from "@/lib/seo";
import Navbar from "@/components/marketing/Navbar";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";

export const metadata = pageMetadata({
  title: "Política de Privacidade",
  description: "Como o Seu Evento trata dados pessoais, cookies e os seus direitos pela LGPD.",
  path: "/privacidade",
  siteName: "Seu Evento",
});

export default function PrivacidadePage() {
  return (
    <>
      <Navbar />
      <main className="bg-slate-50 min-h-screen pt-28 pb-20 px-6 lg:px-16">
        <div className="max-w-3xl mx-auto bg-white p-10 md:p-16 rounded-3xl border border-slate-200 shadow-sm">
          
          <Link href="/" className="inline-flex items-center gap-2 text-emerald-600 font-bold mb-8 hover:text-emerald-700 transition-colors">
            <ArrowLeft size={18} /> Voltar para o início
          </Link>

          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 flex items-center justify-center rounded-2xl">
              <ShieldCheck size={28} />
            </div>
            <h1 className="text-4xl font-black text-slate-900">Políticas de Privacidade</h1>
          </div>
          
          <p className="text-slate-500 mb-10">Última atualização: {siteConfig.legalUpdatedAt}</p>

          <div className="space-y-8 text-slate-700 leading-relaxed">
            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">A sua privacidade é importante para nós</h2>
              <p>É política do <b>Seu Evento (Ação Leve)</b> respeitar a sua privacidade em relação a qualquer informação sua que possamos coletar no site, bem como em outras plataformas que possuímos e operamos.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">1. Coleta de Dados</h2>
              <p>Solicitamos informações pessoais, como nome, e-mail e dados de contato, apenas quando realmente precisamos delas para lhe fornecer um serviço, como a criação do seu painel de organizador. Fazemo-lo por meios justos e legais, com o seu conhecimento e consentimento.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">2. Retenção de Informações</h2>
              <p>Apenas retemos as informações coletadas pelo tempo necessário para fornecer o serviço solicitado. Quando armazenamos dados (como os dados de auditoria do seu evento), protegemos dentro de meios comercialmente aceitáveis ​​para evitar perdas e roubos, bem como acesso, divulgação, cópia, uso ou modificação não autorizados.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">3. Compartilhamento de Dados</h2>
              <p>Não vendemos dados pessoais. Para operar o serviço usamos provedores de infraestrutura que tratam dados em nosso nome: hospedagem da aplicação, banco de dados, limitação de tentativas de login e, quando contratado, processamento de pagamento. Parte desses provedores opera em servidores fora do Brasil, como nos Estados Unidos. Os dados do seu evento (vendas, voluntários e financeiro) são acessados por você e pela sua equipe, conforme as permissões que você define. A equipe da plataforma acessa esses dados apenas para suporte técnico e segurança.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">4. Direitos do Usuário</h2>
              <p>Você é livre para recusar a nossa solicitação de informações pessoais, entendendo que talvez não possamos fornecer alguns dos serviços desejados. A qualquer momento, você pode solicitar a exclusão definitiva da sua conta e do histórico dos seus eventos entrando em contato com nosso suporte.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">5. Dados dos participantes dos seus eventos</h2>
              <p>Em relação aos dados de compradores, voluntários e ganhadores que você registra no sistema, o Organizador decide como e para quê usá-los (controlador) e o Seu Evento atua como operador, tratando esses dados somente para prestar o serviço contratado.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">6. Cookies e terceiros</h2>
              <p>Usamos apenas o cookie necessário para manter o seu login. Para segurança e prestação de contas, o registro de auditoria do evento guarda quem fez cada ação, quando, de qual endereço IP e aparelho. Não usamos cookies de publicidade nem ferramentas de análise de terceiros. As fontes de texto são servidas pelo próprio site, sem chamadas ao Google Fonts.</p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-slate-900 mb-4">7. Seus direitos (LGPD) e contato</h2>
              <p>Nos termos da Lei nº 13.709/2018 (LGPD), você pode pedir confirmação de tratamento, acesso, correção, eliminação e portabilidade dos seus dados. Fale conosco pelo <a href={siteConfig.urls.whatsapp} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp</a>{siteConfig.company.email && <> ou pelo e-mail <a href={`mailto:${siteConfig.company.email}`} className="underline">{siteConfig.company.email}</a></>}.{siteConfig.company.legalName && <> Responsável: {siteConfig.company.legalName}{siteConfig.company.cnpj && `, CNPJ ${siteConfig.company.cnpj}`}.</>}</p>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
