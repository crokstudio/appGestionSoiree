import { cleanText, jsonError, requireEventMember, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };
const modes = new Set(["allocation", "contribution", "poll_single", "poll_multiple"]);

export async function GET(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  const runtime = runtimeEnv();
  const [{ results: modules }, { results: items }] = await Promise.all([
    runtime.DB.prepare("SELECT id, title, description, icon, mode, template_slug AS templateSlug FROM event_modules WHERE event_id = ? AND status = 'open' ORDER BY sort_order, created_at").bind(eventId).all(),
    runtime.DB.prepare(
      `SELECT mi.id, mi.module_id AS moduleId, mi.title, mi.description, mi.capacity,
              COALESCE(SUM(CASE WHEN ms.quantity IS NOT NULL THEN ms.quantity ELSE 0 END), 0) AS selectedQuantity,
              GROUP_CONCAT(CASE WHEN ms.quantity IS NOT NULL THEN u.name END, ', ') AS selectedBy,
              MAX(CASE WHEN ms.member_id = ? THEN 1 ELSE 0 END) AS selectedByMe
         FROM module_items mi JOIN event_modules em ON em.id = mi.module_id
         LEFT JOIN module_selections ms ON ms.item_id = mi.id
         LEFT JOIN event_members selected_member ON selected_member.id = ms.member_id
         LEFT JOIN user u ON u.id = selected_member.user_id
        WHERE em.event_id = ? GROUP BY mi.id ORDER BY mi.sort_order, mi.created_at`
    ).bind(member.memberId, eventId).all(),
  ]);
  return Response.json({ modules, items });
}

export async function POST(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("La soirée est terminée.", 409);
  const body = await request.json() as { title?: string; description?: string; mode?: string; icon?: string; templateSlug?: string };
  const title = cleanText(body.title, 100);
  if (!title) return jsonError("Le nom de l’espace est obligatoire.");
  const mode = modes.has(body.mode || "") ? body.mode as "allocation" | "contribution" | "poll_single" | "poll_multiple" : "allocation";
  const id = crypto.randomUUID();
  const now = Date.now();
  await runtimeEnv().DB.prepare(
    "INSERT INTO event_modules (id, event_id, created_by_member_id, template_slug, title, description, icon, mode, config_json, status, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '{}', 'open', 100, ?, ?)"
  ).bind(id, eventId, member.memberId, cleanText(body.templateSlug, 40) || null, title, cleanText(body.description, 300), cleanText(body.icon, 30) || "list", mode, now, now).run();
  return Response.json({ module: { id, title, description: cleanText(body.description, 300), icon: cleanText(body.icon, 30) || "list", mode, templateSlug: cleanText(body.templateSlug, 40) || null } }, { status: 201 });
}
