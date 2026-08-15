import { jsonError, randomToken, requireEventMember, runtimeEnv, sha256 } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };

export async function POST(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member || member.role !== "organizer") return jsonError("Seul un organisateur peut créer un lien.", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("Cette soirée n’accepte plus d’invitations.", 409);
  const token = randomToken();
  const tokenHash = await sha256(token);
  await runtimeEnv().DB.prepare(
    `INSERT INTO event_invites (id, event_id, created_by_member_id, token_hash, use_count, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`
  ).bind(crypto.randomUUID(), eventId, member.memberId, tokenHash, Date.now()).run();
  const origin = new URL(request.url).origin;
  return Response.json({ inviteUrl: `${origin}/?join=${token}` }, { status: 201 });
}
