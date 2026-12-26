// src/components/demo/StartDemoButton.tsx
"use client";

import { useState, useTransition } from "react";
import { startDemo } from "@/actions/demo";

export default function StartDemoButton({ label }: { label: string }) {
  const [pending, startTransition] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const busy = pending || leaving;

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          startTransition(async () => {
            setError("");
            const res = await startDemo().catch(() => ({ success: false as const, error: "Sem resposta do servidor. Tente de novo." }));
            if (res.success) {
              setLeaving(true);
              window.location.assign(res.url);
            } else setError(res.error);
          })
        }
        className="w-full sm:w-auto bg-orange-500 hover:bg-orange-400 text-black transition px-10 py-5 rounded-2xl font-black text-lg disabled:opacity-60"
      >
        {busy ? "Montando a sua demonstração…" : label}
      </button>
      {error && <p role="alert" className="mt-4 font-bold text-red-400">{error}</p>}
    </div>
  );
}
