// next.config.ts
import type { NextConfig } from "next";

const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "acaoleve.dev.br")
  .replace(/^https?:\/\//, "")
  .replace(/\/$/, "");

const nextConfig: NextConfig = {
  // UM endereço só para o Google: www.acaoleve.dev.br → acaoleve.dev.br (permanente). Antes os dois abriam o site
  // inteiro, e o Google via duas cópias. /api fica de fora: webhook (POST) não deve depender de redirecionamento.
  // ⚠️ Não configure na Vercel o redirecionamento contrário (sem www → www): viraria um laço sem fim.
  async redirects() {
    return [
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: `www.${rootDomain}` }],
        destination: `https://${rootDomain}/:path`,
        permanent: true,
      },
    ];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.vercel-storage.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },

  experimental: {
    serverActions: {
      // Permite Server Actions vindas de qualquer subdomínio do rootDomain.
      // Necessário porque o middleware reescreve sjose.acaoleve.dev.br/live
      // para acaoleve.dev.br/sjose/live internamente, causando mismatch de Origin.
      allowedOrigins: [
        rootDomain,
        `*.${rootDomain}`,
        "localhost:3000",
      ],
    },
  },
};

export default nextConfig;
