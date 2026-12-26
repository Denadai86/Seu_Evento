// src/app/entrar/layout.tsx
//
// Tela de login: qualquer um abre, mas não deve aparecer no Google.

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Entrar | Seu Evento",
  robots: { index: false, follow: false },
};

export default function EntrarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
