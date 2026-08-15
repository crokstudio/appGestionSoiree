import { cleanText, jsonError, requireEventMember, runtimeEnv } from "../../../../../../../lib/server";

type Context = { params: Promise<{ eventId: string; moduleId: string }> };

export async function POST(request: Request, context: Context) {
  const { eventId, moduleId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  const body = await request.json() as { title?: string; description?: string; capacity?: number | null };
  const title = cleanText(body.title, 120);
  if (!title) return jsonError("Le nom de l’option est obligatoire.");
  const capacity = body.capacity == null ? null : Math.min(200, Math.max(1, Math.floor(Number(body.capacity))));
  const id = crypto.randomUUID();
  const result = await runtimeEnv().DB.prepare(
    `INSERT INTO module_items (id, module_id, created_by_member_id, title, description, capacity, metadata_json, sort_order, created_at)
     SELECT ?, em.id, ?, ?, ?, ?, '{}', 100, ? FROM event_modules em WHERE em.id = ? AND em.event_id = ? AND em.status = 'open'`
  ).bind(id, member.memberId, title, cleanText(body.description, 240), capacity, Date.now(), moduleId, eventId).run();
  if (!result.meta.changes) return jsonError("Espace introuvable", 404);
  return Response.json({ item: { id, moduleId, title, description: cleanText(body.description, 240), capacity, selectedQuantity: 0, selectedBy: null, selectedByMe: 0 } }, { status: 201 });
}
