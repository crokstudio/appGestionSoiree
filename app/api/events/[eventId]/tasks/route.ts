import { cleanText, jsonError, requireEventMember, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };

export async function GET(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  const { results } = await runtimeEnv().DB.prepare(
    `SELECT t.id, t.title, t.status, t.assignee_limit AS assigneeLimit, t.due_at AS dueAt,
            GROUP_CONCAT(u.name, ', ') AS assignees
       FROM event_tasks t
       LEFT JOIN task_assignments a ON a.task_id = t.id AND a.status <> 'withdrawn'
       LEFT JOIN event_members em ON em.id = a.member_id LEFT JOIN user u ON u.id = em.user_id
      WHERE t.event_id = ? AND t.status <> 'cancelled'
      GROUP BY t.id ORDER BY t.created_at ASC`
  ).bind(eventId).all();
  return Response.json({ tasks: results });
}

export async function POST(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  const body = await request.json() as { title?: string; assigneeLimit?: number; dueAt?: string | number };
  const title = cleanText(body.title, 180);
  if (!title) return jsonError("Le titre de la tâche est obligatoire.");
  const assigneeLimit = Math.min(50, Math.max(1, Number(body.assigneeLimit || 1)));
  const dueAt = body.dueAt ? new Date(body.dueAt).getTime() : null;
  const id = crypto.randomUUID();
  await runtimeEnv().DB.prepare(
    "INSERT INTO event_tasks (id, event_id, created_by_member_id, title, status, assignee_limit, due_at, created_at) VALUES (?, ?, ?, ?, 'open', ?, ?, ?)"
  ).bind(id, eventId, member.memberId, title, assigneeLimit, Number.isFinite(dueAt) ? dueAt : null, Date.now()).run();
  return Response.json({ task: { id, title, assigneeLimit, dueAt } }, { status: 201 });
}
