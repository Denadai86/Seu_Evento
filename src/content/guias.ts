//src/content/guias.ts
// Guias do Seu Evento. Para criar um novo, copie um objeto e mude o conteúdo.
// Dica: escreva respondendo uma pergunta real que um organizador faria no Google.

export type Secao = { titulo: string; paragrafos?: string[]; lista?: string[] };

export type Guia = {
  slug: string;
  titulo: string; // vira o <h1> e o <title>
  descricao: string; // meta description, até ~155 caracteres
  resumo: string; // primeiro parágrafo: responde a pergunta logo de cara (bom para Google e IAs)
  publicado: string; // AAAA-MM-DD
  atualizado: string; // AAAA-MM-DD
  secoes: Secao[];
};

export const GUIAS: Guia[] = [
  {
    slug: "como-organizar-evento-beneficente-com-cartelas",
    titulo: "Como organizar um evento beneficente com cartelas: checklist completo",
    descricao:
      "Checklist para organizar um evento beneficente com venda de cartelas: equipe, prêmios, patrocinadores, venda por voluntário, sorteio no telão e fechamento do caixa.",
    resumo:
      "Para organizar um evento beneficente com cartelas sem confusão, separe o trabalho em quatro fases: preparar (equipe, prêmios e cartelas), vender (lotes por voluntário e registro de cada venda), conduzir o sorteio (telão e conferência do ganhador) e fechar (caixa e prestação de contas no mesmo dia). Este checklist cobre cada fase.",
    publicado: "2026-12-29",
    atualizado: "2026-12-29",
    secoes: [
      {
        titulo: "1. Preparação: semanas antes",
        lista: [
          "Defina quem coordena, quem cuida do caixa (tesouraria) e quem confere os ganhadores no dia.",
          "Feche a lista de prêmios e de patrocinadores. Patrocinador que aparece no telão durante a noite tem mais motivo para voltar no próximo evento.",
          "Decida quantas rodadas vão acontecer e de que tipo: quina, cartela cheia ou as duas.",
          "Use cartelas separadas para quina e para cartela cheia, cada uma com o seu preço. Isso evita discussão sobre qual cartela vale para qual rodada.",
          "Se quiser incentivar a compra antecipada, defina preços por fase (pré-venda, perto do evento e no dia) antes de começar a vender.",
          "Gere as cartelas com código único e imprima com antecedência, guardando uma margem para reposição.",
        ],
      },
      {
        titulo: "2. Venda: do primeiro lote até o dia",
        paragrafos: [
          "A maior parte dos problemas de um evento beneficente aparece aqui: ninguém sabe exatamente quantas cartelas cada voluntário levou, quantas vendeu e quanto precisa devolver.",
        ],
        lista: [
          "Entregue as cartelas aos voluntários em lotes e anote a quantidade de cada lote.",
          "Registre cada venda no nome de quem vendeu, separando Pix e dinheiro.",
          "Combine um dia para os voluntários acertarem o que venderam antes do evento.",
          "Em vez de metas, use um ranking de vendas visível só para a coordenação e ofereça uma prenda para quem mais vender.",
        ],
      },
      {
        titulo: "3. No dia: sorteio e conferência",
        lista: [
          "Teste a internet do salão e deixe um celular com hotspot de reserva.",
          "Ligue o telão (TV ou projetor) e confira se os números e os patrocinadores aparecem bem de longe.",
          "Decida antes se o sorteio será pelo sistema ou pelo globo de vocês, com o locutor digitando cada número.",
          "Quando alguém gritar, confira a cartela pelo código: ela existe neste evento, está paga e fecha o padrão da rodada?",
          "Combine com antecedência o que fazer se duas pessoas ganharem na mesma pedra: dividir o prêmio ou um ceder ao outro.",
        ],
      },
      {
        titulo: "4. Depois: fechamento e prestação de contas",
        paragrafos: [
          "Feche o caixa no mesmo dia, enquanto todo mundo ainda está no salão. Quanto mais cedo a comunidade vê os números, maior a confiança para o próximo evento.",
        ],
        lista: [
          "Some o arrecadado por forma de pagamento e por voluntário.",
          "Confira cartelas impressas, vendidas e devolvidas.",
          "Registre despesas e prêmios.",
          "Prepare um relatório simples para o conselho e um agradecimento para cada patrocinador.",
        ],
      },
      {
        titulo: "Como o Seu Evento ajuda",
        paragrafos: [
          "O Seu Evento faz essas quatro fases no navegador, sem aplicativo: lotes e vendas por voluntário, telão ao vivo com patrocinadores, conferência do ganhador no servidor e fechamento financeiro em um clique. Você pode testar a demonstração sem cadastro.",
        ],
      },
    ],
  },
  {
    slug: "prestacao-de-contas-evento-beneficente",
    titulo: "Prestação de contas de evento beneficente: o que registrar e como apresentar",
    descricao:
      "O que registrar antes, durante e depois de um evento beneficente para prestar contas com clareza: cartelas, vendas por voluntário, Pix e dinheiro, prêmios e despesas.",
    resumo:
      "Uma boa prestação de contas de evento beneficente mostra, em uma página, quanto entrou (por forma de pagamento e por voluntário), quanto saiu (prêmios e despesas), quantas cartelas foram impressas, vendidas e devolvidas, e quanto sobrou para a causa. O segredo é registrar cada venda no momento em que acontece, e não reconstruir tudo depois.",
    publicado: "2026-12-29",
    atualizado: "2026-12-29",
    secoes: [
      {
        titulo: "Por que a prestação de contas importa",
        paragrafos: [
          "Evento beneficente vive de confiança. Quando a comunidade, o conselho e os patrocinadores veem para onde foi cada real, a próxima edição vende mais fácil. Quando os números ficam na memória de quem organizou, aparecem dúvidas e conflitos, inclusive entre os próprios voluntários.",
        ],
      },
      {
        titulo: "O que registrar",
        lista: [
          "Cartelas: quantas foram impressas, entregues a cada voluntário, vendidas, devolvidas e bloqueadas (perdidas ou com problema), com o motivo.",
          "Vendas: quem vendeu, quantas cartelas, de qual tipo e por qual preço.",
          "Recebimento: quanto entrou em Pix e quanto em dinheiro, por voluntário.",
          "Saídas: valor dos prêmios comprados, aluguel, comida, impressão e outras despesas, com comprovante.",
          "Patrocínio: quem patrocinou, com quanto ou com qual prêmio.",
          "Ocorrências: ganhadores simultâneos, cartelas recusadas na conferência e qualquer correção feita durante o sorteio.",
        ],
      },
      {
        titulo: "Como apresentar",
        paragrafos: [
          "Uma página basta. Comece pelo resultado (quanto sobrou para a causa) e depois mostre o caminho até ele: entradas por forma de pagamento, entradas por voluntário, saídas e o controle das cartelas. Guarde o detalhe completo para quem quiser conferir.",
          "Para o conselho ou a diretoria, inclua o registro das ocorrências. Para os patrocinadores, um resumo de quanto tempo a marca ficou no telão e quantas pessoas estavam no evento.",
        ],
      },
      {
        titulo: "Erros comuns",
        lista: [
          "Anotar as vendas em papel e passar para a planilha só depois do evento.",
          "Misturar o dinheiro de vários voluntários no mesmo envelope.",
          "Não registrar as cartelas devolvidas, o que faz a conta nunca fechar.",
          "Deixar o fechamento para o dia seguinte.",
        ],
      },
      {
        titulo: "Como o Seu Evento ajuda",
        paragrafos: [
          "No Seu Evento, cada venda já nasce vinculada ao voluntário e à forma de pagamento, as cartelas bloqueadas ficam com justificativa e o relatório financeiro sai pronto ao encerrar o evento. A demonstração mostra o relatório que você entregaria a cada patrocinador.",
        ],
      },
    ],
  },
];

export function getGuia(slug: string) {
  return GUIAS.find((g) => g.slug === slug);
}
