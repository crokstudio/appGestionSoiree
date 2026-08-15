import { env } from "cloudflare:workers";
import { createAuth } from "./auth";

export type RuntimeEnvironment = {
  DB: D1Database;
  MEDIA: R2Bucket;
  DATA_ENCRYPTION_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  MAINTENANCE_SECRET?: string;
};

export function runtimeEnv() {
  return env as unknown as RuntimeEnvironment;
}

export async function requireUser(request: Request) {
  const session = await createAuth(request.url).api.getSession({ headers: request.headers });
  if (!session?.user) return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name };
}

export async function requireEventMember(request: Request, eventId: string) {
  const user = await requireUser(request);
  if (!user) return null;
  const row = await runtimeEnv().DB.prepare(
    `SELECT em.id AS memberId, em.role, e.finance_book_id AS financeBookId,
            e.ends_at AS endsAt, e.status
       FROM event_members em
       JOIN events e ON e.id = em.event_id
      WHERE em.event_id = ? AND em.user_id = ? AND em.status = 'active'
      LIMIT 1`
  ).bind(eventId, user.id).first<{
    memberId: string;
    role: "organizer" | "participant";
    financeBookId: string;
    endsAt: number;
    status: string;
  }>();
  return row ? { ...user, ...row } : null;
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, maxLength);
}

export function randomToken(byteLength = 24) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return toBase64Url(bytes);
}

export async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toBase64Url(new Uint8Array(digest));
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
