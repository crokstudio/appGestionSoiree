import { jsonError, requireEventMember, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };

export async function GET(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  const { results } = await runtimeEnv().DB.prepare(
    `SELECT em.id, em.role, em.status, em.requested_at AS requestedAt, u.id AS userId, u.name, u.image
       FROM event_members em JOIN user u ON u.id = em.user_id
      WHERE em.event_id = ? AND em.status IN ('active', 'pending')
      ORDER BY CASE em.status WHEN 'pending' THEN 0 ELSE 1 END, em.requested_at ASC`
  ).bind(eventId).all();
  return Response.json({ members: results, canManage: member.role === "organizer" });
}
