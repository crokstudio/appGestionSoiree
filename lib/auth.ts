import { env } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins";

type AuthEnvironment = {
  DB: D1Database;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
};

function isLocalUrl(value: string) {
  try {
    const hostname = new URL(value).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function createAuth(requestUrl: string) {
  const runtime = env as unknown as AuthEnvironment;
  const baseURL = runtime.BETTER_AUTH_URL || new URL(requestUrl).origin;
  const secret = runtime.BETTER_AUTH_SECRET || (isLocalUrl(baseURL)
    ? "bande-local-development-secret-change-before-deploy"
    : undefined);

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET doit être configuré avant la mise en production.");
  }

  const google = runtime.GOOGLE_CLIENT_ID && runtime.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: runtime.GOOGLE_CLIENT_ID, clientSecret: runtime.GOOGLE_CLIENT_SECRET } }
    : {};

  return betterAuth({
    appName: "Bande",
    baseURL,
    secret,
    database: runtime.DB,
    trustedOrigins: [baseURL],
    socialProviders: google,
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 60 * 5 },
    },
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 10,
        storeToken: "hashed",
        rateLimit: { window: 60, max: 3 },
        async sendMagicLink({ email, url }) {
          if (!runtime.RESEND_API_KEY || !runtime.EMAIL_FROM) {
            throw new Error("L’envoi d’e-mail n’est pas encore configuré.");
          }

          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${runtime.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: runtime.EMAIL_FROM,
              to: email,
              subject: "Ton lien pour rejoindre Bande",
              html: `<div style="font-family:Arial,sans-serif;color:#211c2a;max-width:520px;margin:auto;padding:32px"><h1 style="font-size:30px">On t’attend sur Bande</h1><p>Utilise ce lien sécurisé pour te connecter. Il expire dans 10 minutes.</p><p style="margin:28px 0"><a href="${url}" style="background:#694be2;color:white;padding:13px 18px;border-radius:12px;text-decoration:none;font-weight:700">Me connecter</a></p><p style="color:#6f6977;font-size:12px">Si tu n’as pas demandé ce lien, tu peux ignorer cet e-mail.</p></div>`,
            }),
          });

          if (!response.ok) {
            throw new Error("Le fournisseur d’e-mail a refusé l’envoi.");
          }
        },
      }),
    ],
  });
}
