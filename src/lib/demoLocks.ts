// src/lib/demoLocks.ts
//
// O QUE CADA CADEADO DA DEMONSTRAÇÃO EXPLICA. É a vitrine das ferramentas: escreva só o que o sistema faz hoje.
// Para trancar uma área da tela, coloque data-demo-lock="<chave>" no elemento que a envolve. Links para telas
// trancadas são reconhecidos pelo endereço (HREF_LOCKS), sem precisar marcar nada.

export type DemoFeature = { title: string; what: string; points: string[] };

export const DEMO_FEATURES = {
  cartelas: {
    title: "Gerar e imprimir cartelas",
    what: "Crie as cartelas do evento em lotes, todas diferentes entre si, e imprima do seu jeito.",
    points: [
      "Cartelas de quina e de cartela cheia, cada uma com o seu preço",
      "Código único e QR Code em cada cartela, para o fiscal conferir na hora",
      "Escolha o visual, colorido ou preto e branco, com canhoto para o voluntário",
    ],
  },
  patrocinadores: {
    title: "Cadastrar patrocinadores",
    what: "Coloque o nome e o logo de quem apoia a festa. A cada pedra sorteada, um deles aparece no telão.",
    points: [
      "Rodízio automático e igual para todos",
      "O locutor vê quem anunciar na próxima pedra",
      "Relatório de exposição para entregar a cada patrocinador",
    ],
  },
  rodadas: {
    title: "Montar as rodadas e os prêmios",
    what: "Defina os prêmios da noite, a ordem e quem oferece cada um.",
    points: [
      "Rodada de quina ou de cartela cheia",
      "Sorteio digital ou com o seu globo de verdade, rodada por rodada",
      "Arraste para mudar a ordem",
    ],
  },
  bonus: {
    title: "Programar rodadas bônus",
    what: "Sorteie uma cartela paga entre um bingo e outro, para manter todo mundo animado.",
    points: [
      "Prêmio e patrocinador próprios",
      "Só concorre cartela paga",
      "Se o dono não aparecer, o locutor sorteia outra, e tudo fica registrado",
    ],
  },
  fases: {
    title: "Fases de preço",
    what: "Venda mais barato antes da festa e mude o preço conforme a data, sem depender de ninguém lembrar.",
    points: [
      "Preços diferentes para pré-venda, véspera e dia do evento",
      "Quina e cartela cheia com valores separados",
      "O voluntário só vende pelo preço que está valendo",
    ],
  },
  precos: {
    title: "Preço das cartelas",
    what: "Defina quanto custa a cartela de quina e a de cartela cheia.",
    points: ["Só o administrador altera", "Toda mudança de preço fica na auditoria"],
  },
  situacao: {
    title: "Abrir e encerrar o evento",
    what: "Controle quando o evento está em preparação, aberto para vendas ou encerrado.",
    points: ["As vendas só funcionam com o evento ativo"],
  },
  equipe: {
    title: "Equipe de voluntários",
    what: "Cada voluntário entra com o próprio acesso e só vê o que precisa.",
    points: [
      "Funções separadas: vendedor, palco, fiscal, tesoureiro e conselho",
      "Entrada com PIN simples, pelo celular, sem instalar aplicativo",
      "Traga a equipe de um evento para outro de uma vez",
    ],
  },
  tesouraria: {
    title: "Tesouraria",
    what: "Saiba com quem está cada cartela e quanto cada voluntário tem para acertar.",
    points: [
      "Entregue cartelas por quantidade, sem bipar uma por uma",
      "Receba o acerto com o valor já calculado",
      "Bloqueie cartela perdida para ela não ser premiada",
    ],
  },
  pdv: {
    title: "Vendas pelo celular",
    what: "O voluntário vende pelo próprio celular e a cartela já fica paga no sistema.",
    points: [
      "Leitura do QR Code pela câmera",
      "Dinheiro ou Pix, com o valor certo na tela",
      "Errou? Dá para desfazer a última venda em até 10 minutos",
    ],
  },
  pix: {
    title: "Pix do evento",
    what: "Cadastre a chave Pix da entidade. O dinheiro cai direto na conta de vocês.",
    points: ["O comprador vê o Pix já com o valor da compra", "Sem taxa do Seu Evento sobre as vendas"],
  },
  fechamento: {
    title: "Fechamento de caixa",
    what: "Termine a festa com as contas prontas para apresentar ao conselho ou à comunidade.",
    points: ["Total por voluntário e por forma de pagamento", "Diferenças e pendências aparecem no relatório", "Pronto para imprimir"],
  },
  extrato: {
    title: "Extrato por voluntário",
    what: "Um resumo de cada voluntário, com o que recebeu, vendeu, devolveu e acertou.",
    points: ["Pronto para imprimir e assinar"],
  },
  consulta: {
    title: "Consulta de cartelas",
    what: "Ache qualquer cartela pelo código e veja a situação e com quem ela está.",
    points: ["Bloqueie ou desbloqueie com justificativa", "Cada bloqueio fica na auditoria"],
  },
  ranking: {
    title: "Ranking de vendas",
    what: "Veja quem mais vendeu e reconheça a dedicação dos voluntários.",
    points: ["Por quantidade ou por valor", "Só o administrador vê"],
  },
  eventos: {
    title: "Criar eventos",
    what: "Cada festa tem as próprias cartelas, equipe, prêmios e contas.",
    points: ["Planos para um evento, três eventos ou eventos ilimitados por 12 meses"],
  },
} as const satisfies Record<string, { title: string; what: string; points: readonly string[] }>;

export type DemoFeatureKey = keyof typeof DEMO_FEATURES;

export const isDemoFeature = (key: unknown): key is DemoFeatureKey =>
  typeof key === "string" && Object.prototype.hasOwnProperty.call(DEMO_FEATURES, key);

/** Trecho final do endereço → cadeado. Usado nos cliques, no estilo e no redirecionamento do proxy. */
export const HREF_LOCKS: readonly (readonly [string, DemoFeatureKey])[] = [
  ["/equipe", "equipe"],
  ["/tesouraria", "tesouraria"],
  ["/relatorio", "fechamento"],
  ["/finance", "fechamento"],
  ["/extrato", "extrato"],
  ["/cartelas", "consulta"],
  ["/ranking", "ranking"],
  ["/modelo", "cartelas"],
  ["/print", "cartelas"],
  ["/imprimir", "cartelas"],
  ["/vendas", "pdv"],
];

export function lockForPath(pathname: string): DemoFeatureKey | null {
  const path = pathname.replace(/\/+$/, "");
  if (path.startsWith("/manual")) return null; // "Imprimir" do manual não é impressão de cartela
  return HREF_LOCKS.find(([end]) => path.endsWith(end))?.[1] ?? null;
}
