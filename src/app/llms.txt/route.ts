//src/app/llms.txt/route.ts
// Resumo do site em texto simples para ferramentas de IA (https://acaoleve.dev.br/llms.txt).
// Custa 5 minutos e não prejudica nada, mas hoje quase nenhuma IA lê este arquivo:
// o que mais pesa é o conteúdo das páginas e as menções em outros sites.
import { GUIAS } from "@/content/guias";
import { siteConfig } from "@/config/site";

const SITE_URL = siteConfig.url;
const CONTACT_EMAIL = siteConfig.company.email;

export const dynamic = "force-static";

export function GET() {
  const guias = GUIAS.map((g) => `- [${g.titulo}](${SITE_URL}/guias/${g.slug}): ${g.descricao}`).join("\n");

  const body = `# Seu Evento

> Sistema online para organizar eventos beneficentes com venda de cartelas (como bingos beneficentes) em igrejas, paróquias, ONGs, associações e clubes no Brasil. Funciona no navegador, sem aplicativo. Desenvolvido pela Ação Leve DEV (São Paulo).

## O que faz
- Venda de cartelas por voluntário, com separação entre Pix e dinheiro
- Lotes de cartelas por voluntário e prestação de contas automática
- Telão ao vivo em qualquer TV ou projetor, com patrocinadores em exibição
- Sorteio digital ou com globo manual (o locutor digita o número)
- Conferência do ganhador no servidor: cartela existe, está paga e fecha o padrão da rodada
- Rodadas de quina e cartela cheia, rodada bônus e fechamento financeiro em um clique

## Planos (pagamento único, sem mensalidade e sem taxa por cartela)
- Evento Único: R$ 199 (1 evento, acesso até 7 dias após a data)
- 3 Eventos: R$ 299 (válido por 12 meses)
- Anual: R$ 499 (eventos ilimitados por 12 meses)
- Garantia de 7 dias com reembolso integral; 30 dias se nenhuma cartela tiver sido vendida

## Páginas
- [Página inicial](${SITE_URL}/): recursos, planos e perguntas frequentes
- [Demonstração grátis](${SITE_URL}/demo): teste sem cadastro
- [Guias](${SITE_URL}/guias)
${guias}

## Contato
- E-mail: ${CONTACT_EMAIL}
- WhatsApp: pelo botão no site
`;

  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
