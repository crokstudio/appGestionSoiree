import { jsonError, requireEventMember, runtimeEnv } from "../../../../../../lib/server";

type Context = { params: Promise<{ eventId: string; memberId: string }> };

export async function PATCH(request: Request, context: Context) {
  const { eventId, memberId } = await context.params;
  const organizer = await requireEventMember(request, eventId);
  if (!organizer || organizer.role !== "organizer") return jsonError("Accès organisateur requis", 403);
  if (Date.now() >= organizer.endsAt) return jsonError("La soirée est terminée.", 409);
  const body = await request.json() as { action?: "approve" | "decline" };
  if (!body.action || !["approve", "decline"].includes(body.action)) return jsonError("Action invalide");
  const runtime = runtimeEnv();
  const target = await runtime.DB.prepare(
    "SELECT em.user_id AS userId, e.finance_book_id AS bookId, u.name FROM event_members em JOIN events e ON e.id = em.event_id JOIN user u ON u.id = em.user_id WHERE em.id = ? AND em.event_id = ? AND em.status = 'pending' LIMIT 1"
  ).bind(memberId, eventId).first<{ userId: string; bookId: string; name: string }>();
  if (!target) return jsonError("Demande introuvable", 404);
  const now = Date.now();
  const statements: D1PreparedStatement[] = [runtime.DB.prepare(
    "UPDATE event_members SET status = ?, joined_at = ?, approved_at = ? WHERE id = ?"
  ).bind(body.action === "approve" ? "active" : "declined", body.action === "approve" ? now : null, body.action === "approve" ? now : null, memberId)];
  if (body.action === "approve") statements.push(runtime.DB.prepare(
    "INSERT OR IGNORE INTO finance_participants (id, book_id, user_id, display_name_snapshot, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), target.bookId, target.userId, target.name, now));
  await runtime.DB.batch(statements);
  return Response.json({ ok: true, status: body.action === "approve" ? "active" : "declined" });
}
