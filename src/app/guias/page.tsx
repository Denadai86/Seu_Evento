//src/app/guias/page.tsx
import Link from "next/link";
import { GUIAS } from "@/content/guias";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/config/site";

export const metadata = pageMetadata({
  title: "Guias para organizar eventos beneficentes",
  description:
    "Guias práticos para quem organiza eventos beneficentes em igrejas, ONGs e associações: venda de cartelas, voluntários, sorteio e prestação de contas.",
  path: "/guias",
  siteName: siteConfig.name,
});

export default function GuiasPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="mb-4 text-3xl font-bold md:text-4xl">Guias para organizar eventos beneficentes</h1>
      <p className="mb-8 text-lg">
        Material prático para quem organiza eventos beneficentes em igrejas, paróquias, ONGs e associações.
      </p>
      <ul className="space-y-6">
        {GUIAS.map((g) => (
          <li key={g.slug}>
            <Link href={`/guias/${g.slug}`} className="text-xl font-semibold underline">
              {g.titulo}
            </Link>
            <p className="mt-1 opacity-80">{g.descricao}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
