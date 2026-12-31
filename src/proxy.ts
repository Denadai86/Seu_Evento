// src/proxy.ts

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getRootDomain, isLocalHost, toLogin, toSubdomain, to } from "@/lib/middleware/helpers";
import { isPublicPath } from "@/lib/publicRoutes";
import { appOrigin, isDemoPathOpen, isDemoSubdomain } from "@/lib/demo";
import { lockForPath } from "@/lib/demoLocks";


export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|opengraph-image|.*\\.(?:svg|png|jpg|jpeg|gif|ico|webp|pdf|webmanifest|txt)$).*)",
  ],
};

export default auth((req) => {
  const hostname = req.headers.get("host") || "";

  // ⚠️ Com AUTH_URL/NEXTAUTH_URL definida, o NextAuth troca o endereço de req.nextUrl pelo do site principal, mesmo
  // quando a visita é num subdomínio. O rewrite lá embaixo ia então para OUTRO endereço, passava de novo por este
  // proxy como "/cliente/projector" no site principal e caía no login (demonstração e telão sem login).
  // Por isso o endereço verdadeiro (cabeçalho Host) é devolvido aqui. No localhost o Next já cuida disso.
  const url = req.nextUrl.clone();
  if (hostname && !isLocalHost(hostname)) {
    url.protocol = "https:";
    url.port = "";
    url.host = hostname;
  }

  const rootDomain = getRootDomain();

  const isRootDomain =
    hostname === rootDomain ||
    hostname === `www.${rootDomain}` ||
    hostname === "localhost:3000";

  const currentSubdomain = isRootDomain ? null : hostname.split(".")[0];
  const cookieSubdomain = req.auth?.user?.subdomain ?? (req.auth?.user as any)?.tenant?.subdomain;
  const onDemo = isDemoSubdomain(currentSubdomain);

  // O cookie vale para todos os subdomínios. A sessão de uma DEMONSTRAÇÃO só conta no endereço dela: no site
  // principal o visitante continua visitante (senão "Quero no meu evento" o jogaria de volta para a demo).
  const session = isDemoSubdomain(cookieSubdomain) && cookieSubdomain !== currentSubdomain ? null : req.auth;
  const role = session?.user?.role;
  const userSubdomain = session ? cookieSubdomain : undefined;

  // ── ROTAS PÚBLICAS (definidas primeiro — usadas em múltiplos checks abaixo) ──
  // A lista fica em src/lib/publicRoutes.ts (com testes).
  const isPublicRoute = isPublicPath(url.pathname);

  // ── 0. DEMONSTRAÇÃO PÚBLICA ──────────────────────────────────────────────
  if (onDemo && url.pathname !== "/entrar/magico") {
    // Venceu, foi apagada ou o endereço é de outro visitante: convida a abrir outra, em vez da tela de login.
    const mine = !!session && userSubdomain === currentSubdomain && !(session as any).error;
    if (!mine && !isPublicRoute) {
      return NextResponse.redirect(`${appOrigin(hostname, rootDomain)}/demo?fim=1`);
    }
    if (url.pathname === "/" || url.pathname === "/entrar") return to(url, "/live");
    if (req.method === "GET" && !isDemoPathOpen(url.pathname)) {
      const next = url.clone();
      next.pathname = "/live";
      next.search = "";
      const lock = lockForPath(url.pathname);
      if (lock) next.searchParams.set("cadeado", lock);
      return NextResponse.redirect(next);
    }
  }

  // ── 1. SESSÃO INVÁLIDA ───────────────────────────────────────────────────
  // ✅ Só bloqueia rotas protegidas — /projector e /cartela são públicos
  // e não exigem sessão válida (ex: telão aberto por visitante)
  if (!isPublicRoute && (session as any)?.error === "RefreshAccessTokenError") {
    return toLogin(url, "session_expired");
  }

  // ── 2. ROTEAMENTO PÓS-LOGIN ──────────────────────────────────────────────
   const hasSessionError = !!(session as any)?.error;
  if ((url.pathname === "/" || url.pathname === "/entrar") && session && !hasSessionError) {
    if (role === "SUPER_ADMIN") return to(url, "/admin");

    if (userSubdomain) {
      if (isRootDomain || currentSubdomain !== userSubdomain) {
        if (role === "ORG_ADMIN") return toSubdomain(url, userSubdomain, "/dashboard");
        if (role === "STAFF")     return toSubdomain(url, userSubdomain, "/vendas");
      }
      if (role === "ORG_ADMIN") return to(url, "/dashboard");
      if (role === "STAFF")     return to(url, "/vendas");
    }
  }

  // ── 3. PROTEÇÃO DE ROTAS PRIVADAS ─────────────────────────────────────────
  if (!isPublicRoute && !session) {
    return toLogin(url, undefined, url.pathname);
  }

  // ── 4. ISOLAMENTO CROSS-TENANT E RBAC ─────────────────────────────────────
  if (session && role !== "SUPER_ADMIN") {
    // Exceção: entrar numa demonstração pelo link de uso único, mesmo já estando em outra conta (a página avisou).
    const enteringDemo = onDemo && url.pathname === "/entrar/magico";
    if (!isRootDomain && userSubdomain !== currentSubdomain && !enteringDemo) {
      if (req.headers.has("next-action") || req.method !== "GET") {
        return new NextResponse("Forbidden: Tentativa de manipulação cross-tenant.", { status: 403 });
      }
      return toLogin(url, "AccessDenied");
    }

    if (role === "STAFF" && (url.pathname.startsWith("/dashboard") || url.pathname.startsWith("/admin"))) {
      // Tesoureiro e Conselho abrem SÓ as telas de gestão de UM evento. Quem decide se a pessoa pode entrar
      // é a própria página (permissão por evento): o proxy só afasta o que nunca é de voluntário.
      const staffManagementPage =
        /^\/dashboard\/[^/]+\/(tesouraria|relatorio|extrato|cartelas|resultados|patrocinadores|auditoria)(\/|$)/.test(url.pathname);
      if (!staffManagementPage) return to(url, "/vendas");
    }
  }

  // ── 5. MULTI-TENANT REWRITE ───────────────────────────────────────────────
  if (currentSubdomain) {
    // /entrar EXATO é global — /entrar/magico cai no rewrite normalmente
    const isGlobalRoute =
      url.pathname === "/entrar" ||
      ["/api", "/_next"].some((r) => url.pathname === r || url.pathname.startsWith(r + "/"));

    if (!isGlobalRoute) {
      const rewriteUrl = url.clone();
      rewriteUrl.pathname = `/${currentSubdomain}${url.pathname}`;

      const response = (req.headers.has("next-action") || req.method === "POST")
        ? NextResponse.rewrite(rewriteUrl, { request: { headers: req.headers } })
        : NextResponse.rewrite(rewriteUrl);

      response.headers.set("x-middleware-cache", "no-cache");
      return response;
    }
  }

  return NextResponse.next();
});