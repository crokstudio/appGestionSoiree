import { jsonError, requireEventMember, runtimeEnv } from "../../../../../../../../../lib/server";

type Context = { params: Promise<{ eventId: string; moduleId: string; itemId: string }> };

export async function POST(request: Request, context: Context) {
  const { eventId, moduleId, itemId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  const result = await runtimeEnv().DB.prepare(
    `INSERT INTO module_selections (id, item_id, member_id, quantity, created_at)
     SELECT ?, mi.id, ?, 1, ? FROM module_items mi JOIN event_modules em ON em.id = mi.module_id
      WHERE mi.id = ? AND mi.module_id = ? AND em.event_id = ? AND em.status = 'open'
        AND (mi.capacity IS NULL OR (SELECT COALESCE(SUM(quantity), 0) FROM module_selections WHERE item_id = mi.id) < mi.capacity)
     ON CONFLICT(item_id, member_id) DO UPDATE SET quantity = 1`
  ).bind(crypto.randomUUID(), member.memberId, Date.now(), itemId, moduleId, eventId).run();
  if (!result.meta.changes) return jsonError("Option complète ou introuvable.", 409);
  return Response.json({ ok: true });
}

export async function DELETE(request: Request, context: Context) {
  const { eventId, moduleId, itemId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  await runtimeEnv().DB.prepare(
    "DELETE FROM module_selections WHERE item_id = ? AND member_id = ? AND EXISTS(SELECT 1 FROM module_items mi JOIN event_modules em ON em.id = mi.module_id WHERE mi.id = ? AND mi.module_id = ? AND em.event_id = ?)"
  ).bind(itemId, member.memberId, itemId, moduleId, eventId).run();
  return Response.json({ ok: true });
}
