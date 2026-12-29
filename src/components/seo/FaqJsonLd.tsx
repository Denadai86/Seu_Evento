//src/components/seo/FaqJsonLd.tsx
// Use na home, passando as MESMAS perguntas e respostas que aparecem na tela:
//   <FaqJsonLd itens={FAQ} />
// (se o FAQ hoje está escrito direto no JSX, mova para um array e use nos dois lugares)
// Obs.: o Google não mostra mais FAQ como "resultado enriquecido" para a maioria dos sites,
// mas o bloco ajuda buscadores e IAs a entender perguntas e respostas. Não prejudica.

export type ItemFaq = { pergunta: string; resposta: string };

export function FaqJsonLd({ itens }: { itens: ItemFaq[] }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: itens.map((i) => ({
      "@type": "Question",
      name: i.pergunta,
      acceptedAnswer: { "@type": "Answer", text: i.resposta },
    })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
