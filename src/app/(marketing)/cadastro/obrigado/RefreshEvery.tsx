// src/app/(marketing)/cadastro/obrigado/RefreshEvery.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Recarrega a página a cada poucos segundos (até 10 minutos) enquanto o pagamento não é confirmado. */
export default function RefreshEvery({ seconds = 6 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      if (Date.now() - started > 10 * 60 * 1000) clearInterval(id);
      else router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
