//src/app/[subdomain]/entrar/magico/page.tsx

"use client";

import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useParams, useSearchParams } from "next/navigation";
import { isDemoSubdomain } from "@/lib/demo";

// Entrada por link de uso único: acesso remoto do suporte e demonstração pública.
export default function MagicoPage() {
  // useParams: no Next 16 o `params` da página é uma Promise; lido direto, o subdomínio chegava vazio.
  const { subdomain } = useParams<{ subdomain: string }>();
  const token = useSearchParams().get("t");
  const [failed, setFailed] = useState(false);
  const started = useRef(false); // o link vale UMA vez: não pode ser usado duas (efeito repetido em desenvolvimento)
  const demo = isDemoSubdomain(subdomain);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    signIn("magic-token", { token, subdomain, redirect: false })
      .then((res) => {
        if (!res?.ok || res.error) setFailed(true);
        else window.location.replace(demo ? "/live" : "/dashboard");
      })
      .catch(() => setFailed(true));
  }, [token, subdomain, demo]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center">
      {failed || !token ? (
        <p className="text-red-400 font-semibold">
          {demo ? "Este link já foi usado ou venceu. Volte ao site e abra outra demonstração." : "Link inválido ou expirado. Solicite um novo acesso."}
        </p>
      ) : (
        <p className="text-slate-300">{demo ? "Montando a sua demonstração…" : "Autenticando, aguarde..."}</p>
      )}
    </div>
  );
}
