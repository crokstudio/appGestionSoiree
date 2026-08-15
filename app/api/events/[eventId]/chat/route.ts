import { cleanText, jsonError, requireEventMember, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };

export async function GET(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  const after = Number(new URL(request.url).searchParams.get("after") || 0);
  const { results } = await runtimeEnv().DB.prepare(
    `SELECT cm.id, cm.body, cm.kind, cm.created_at AS createdAt, cm.edited_at AS editedAt,
            u.id AS authorId, u.name AS authorName, u.image AS authorImage
       FROM chat_messages cm JOIN event_members em ON em.id = cm.sender_member_id JOIN user u ON u.id = em.user_id
      WHERE cm.event_id = ? AND cm.deleted_at IS NULL AND cm.created_at > ?
      ORDER BY cm.created_at ASC, cm.id ASC LIMIT 100`
  ).bind(eventId, Number.isFinite(after) ? after : 0).all();
  return Response.json({ messages: results, cursor: results.length ? (results.at(-1) as { createdAt: number }).createdAt : after });
}

export async function POST(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("Le chat est maintenant fermé.", 409);
  const body = await request.json() as { text?: string; clientMessageId?: string };
  const text = cleanText(body.text, 2000);
  if (!text) return jsonError("Le message est vide.");
  const clientMessageId = cleanText(body.clientMessageId, 100) || crypto.randomUUID();
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  await runtimeEnv().DB.prepare(
    "INSERT OR IGNORE INTO chat_messages (id, event_id, sender_member_id, client_message_id, body, kind, created_at) VALUES (?, ?, ?, ?, ?, 'user', ?)"
  ).bind(id, eventId, member.memberId, clientMessageId, text, createdAt).run();
  return Response.json({ message: { id, text, createdAt, clientMessageId } }, { status: 201 });
}
