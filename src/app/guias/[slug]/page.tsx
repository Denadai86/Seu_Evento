//src/app/guias/[slug]/page.tsx
import { notFound } from "next/navigation";
import Link from "next/link";
import { GUIAS, getGuia } from "@/content/guias";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/config/site";

const SITE_URL = siteConfig.url;

export function generateStaticParams() {
  return GUIAS.map((g) => ({ slug: g.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const guia = getGuia(slug);
  if (!guia) return {};
  return pageMetadata({
    title: guia.titulo,
    description: guia.descricao,
    path: `/guias/${guia.slug}`,
    siteName: siteConfig.name,
  });
}

export default async function GuiaPage({ params }: Props) {
  const { slug } = await params;
  const guia = getGuia(slug);
  if (!guia) notFound();

  const url = `${SITE_URL}/guias/${guia.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: guia.titulo,
        description: guia.descricao,
        inLanguage: "pt-BR",
        datePublished: guia.publicado,
        dateModified: guia.atualizado,
        mainEntityOfPage: url,
        author: { "@type": "Organization", name: "Ação Leve DEV", url: SITE_URL },
        publisher: { "@id": `${SITE_URL}/#org` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Guias", item: `${SITE_URL}/guias` },
          { "@type": "ListItem", position: 3, name: guia.titulo, item: url },
        ],
      },
    ],
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <nav className="mb-6 text-sm opacity-70">
        <Link href="/">Início</Link> / <Link href="/guias">Guias</Link>
      </nav>
      <article>
        <h1 className="mb-4 text-3xl font-bold md:text-4xl">{guia.titulo}</h1>
        <p className="mb-2 text-sm opacity-60">
          Atualizado em {new Date(guia.atualizado + "T12:00:00").toLocaleDateString("pt-BR")}
        </p>
        <p className="mb-8 text-lg leading-relaxed">{guia.resumo}</p>

        {guia.secoes.map((s) => (
          <section key={s.titulo} className="mb-8">
            <h2 className="mb-3 text-2xl font-semibold">{s.titulo}</h2>
            {s.paragrafos?.map((p, i) => (
              <p key={i} className="mb-3 leading-relaxed">{p}</p>
            ))}
            {s.lista && (
              <ul className="list-disc space-y-2 pl-6">
                {s.lista.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/demo" className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-black">
            Testar a demonstração
          </Link>
          <Link href="/#planos" className="rounded-lg border px-5 py-3 font-semibold">
            Ver planos
          </Link>
        </div>
      </article>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </main>
  );
}
