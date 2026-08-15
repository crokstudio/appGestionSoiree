import { jsonError, requireEventMember, runtimeEnv } from "../../../../../../lib/server";

type Context = { params: Promise<{ eventId: string; taskId: string }> };

export async function PATCH(request: Request, context: Context) {
  const { eventId, taskId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  const body = await request.json() as { done?: boolean };
  const task = await runtimeEnv().DB.prepare(
    `SELECT t.id, t.created_by_member_id AS createdBy,
            EXISTS(SELECT 1 FROM task_assignments a WHERE a.task_id = t.id AND a.member_id = ? AND a.status <> 'withdrawn') AS assigned
       FROM event_tasks t WHERE t.id = ? AND t.event_id = ? LIMIT 1`
  ).bind(member.memberId, taskId, eventId).first<{ id: string; createdBy: string; assigned: number }>();
  if (!task) return jsonError("Tâche introuvable", 404);
  if (member.role !== "organizer" && task.createdBy !== member.memberId && !task.assigned) {
    return jsonError("Seul l’organisateur ou une personne inscrite peut terminer cette tâche.", 403);
  }
  const done = body.done === true;
  await runtimeEnv().DB.prepare(
    "UPDATE event_tasks SET status = ?, completed_at = ? WHERE id = ? AND event_id = ?"
  ).bind(done ? "completed" : "open", done ? Date.now() : null, taskId, eventId).run();
  return Response.json({ ok: true, status: done ? "completed" : "open" });
}
