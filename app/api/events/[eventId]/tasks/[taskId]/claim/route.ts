import { jsonError, requireEventMember, runtimeEnv } from "../../../../../../../lib/server";

type Context = { params: Promise<{ eventId: string; taskId: string }> };

export async function POST(request: Request, context: Context) {
  const { eventId, taskId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  const runtime = runtimeEnv();
  const result = await runtime.DB.prepare(
    `INSERT INTO task_assignments (task_id, member_id, status, created_at)
     SELECT t.id, ?, 'claimed', ? FROM event_tasks t
      WHERE t.id = ? AND t.event_id = ? AND t.status = 'open'
        AND ((SELECT status FROM task_assignments WHERE task_id = t.id AND member_id = ?) IN ('claimed', 'completed')
          OR (SELECT COUNT(*) FROM task_assignments a WHERE a.task_id = t.id AND a.status IN ('claimed', 'completed')) < t.assignee_limit)
     ON CONFLICT(task_id, member_id) DO UPDATE SET status = 'claimed'`
  ).bind(member.memberId, Date.now(), taskId, eventId, member.memberId).run();
  if (!result.meta.changes) return jsonError("Tâche introuvable ou toutes les places sont prises.", 409);
  return Response.json({ ok: true });
}

export async function DELETE(request: Request, context: Context) {
  const { eventId, taskId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  await runtimeEnv().DB.prepare(
    "UPDATE task_assignments SET status = 'withdrawn' WHERE task_id = ? AND member_id = ?"
  ).bind(taskId, member.memberId).run();
  return Response.json({ ok: true });
}
