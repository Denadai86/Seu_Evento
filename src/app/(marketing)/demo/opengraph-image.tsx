// src/app/(marketing)/demo/opengraph-image.tsx
// Prévia (1200x630) do link da demonstração no WhatsApp: é o link que você manda para o cliente.
import { ImageResponse } from "next/og";

export const alt = "Teste o Seu Evento em 3 minutos, sem cadastro";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function DemoOpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: 80,
          background: "linear-gradient(135deg, #113a20 0%, #091510 60%, #000000 100%)", color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 700 }}>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: "#facc15" }}>Seu Evento</div>
          <div style={{ display: "flex", fontSize: 80, fontWeight: 800, lineHeight: 1.05, marginTop: 24 }}>Teste em 3 minutos</div>
          <div style={{ display: "flex", fontSize: 36, marginTop: 28, color: "#d4d4d8" }}>Conduza o sorteio e veja o telão</div>
          <div style={{ display: "flex", alignSelf: "flex-start", marginTop: 44, padding: "18px 34px", borderRadius: 20, background: "#f97316", color: "#000000", fontSize: 34, fontWeight: 800 }}>
            Grátis e sem cadastro
          </div>
        </div>
        <div
          style={{
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 300, height: 300,
            borderRadius: 150, background: "radial-gradient(circle at 35% 30%, #fef08a 0%, #facc15 45%, #ca8a04 100%)", color: "#000000",
          }}
        >
          <div style={{ display: "flex", fontSize: 50, fontWeight: 700, opacity: 0.6 }}>N</div>
          <div style={{ display: "flex", fontSize: 130, fontWeight: 800, lineHeight: 1 }}>43</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
