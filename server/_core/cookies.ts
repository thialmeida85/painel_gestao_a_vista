import type { CookieOptions, Request } from "express";

export function getSessionCookieOptions(_req: Request): CookieOptions {
  const isProduction = process.env.NODE_ENV === "production";
  // Em produção (HTTPS/Render) o cookie precisa de Secure; SameSite=None só
  // acompanha Secure=true. Em desenvolvimento local (HTTP) usamos Lax para o
  // navegador aceitar o cookie sem HTTPS.
  return {
    httpOnly: true,
    path: "/",
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction,
  };
}
