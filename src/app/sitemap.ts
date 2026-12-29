//src/app/sitemap.ts
import type { MetadataRoute } from "next";

import { GUIAS } from "@/content/guias";
import { siteConfig } from "@/config/site";

const SITE_URL = siteConfig.url;

// Atualize esta data quando mudar o conteúdo das páginas fixas.
const ATUALIZADO = new Date("2026-12-29");

export default function sitemap(): MetadataRoute.Sitemap {
  const fixas: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: ATUALIZADO, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/demo`, lastModified: ATUALIZADO, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/guias`, lastModified: ATUALIZADO, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/cadastro`, lastModified: ATUALIZADO, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/termos`, lastModified: ATUALIZADO, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacidade`, lastModified: ATUALIZADO, changeFrequency: "yearly", priority: 0.2 },
  ];

  const guias: MetadataRoute.Sitemap = GUIAS.map((g) => ({
    url: `${SITE_URL}/guias/${g.slug}`,
    lastModified: new Date(g.atualizado),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [...fixas, ...guias];
}
