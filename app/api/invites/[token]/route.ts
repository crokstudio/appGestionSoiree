import { jsonError, requireUser, runtimeEnv, sha256 } from "../../../../lib/server";

type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: Context) {
  const { token } = await context.params;
  const tokenHash = await sha256(token);
  const now = Date.now();
  const invite = await runtimeEnv().DB.prepare(
    `SELECT e.id, e.title, e.starts_at AS startsAt, e.ends_at AS endsAt,
            e.place_label AS placeLabel, e.join_policy AS joinPolicy,
            u.name AS organizerName
       FROM event_invites i JOIN events e ON e.id = i.event_id JOIN user u ON u.id = e.creator_user_id
      WHERE i.token_hash = ? AND i.revoked_at IS NULL
        AND (i.expires_at IS NULL OR i.expires_at > ?)
        AND (i.max_uses IS NULL OR i.use_count < i.max_uses)
        AND e.status = 'active' AND e.ends_at > ? LIMIT 1`
  ).bind(tokenHash, now, now).first();
  if (!invite) return jsonError("Ce lien d’invitation n’est plus valide.", 404);
  return Response.json({ invite });
}

export async function POST(request: Request, context: Context) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connecte-toi avant de rejoindre la soirée.", 401);
  const { token } = await context.params;
  const tokenHash = await sha256(token);
  const runtime = runtimeEnv();
  const now = Date.now();
  const invite = await runtime.DB.prepare(
    `SELECT i.id AS inviteId, e.id AS eventId, e.finance_book_id AS financeBookId, e.join_policy AS joinPolicy
       FROM event_invites i JOIN events e ON e.id = i.event_id
      WHERE i.token_hash = ? AND i.revoked_at IS NULL
        AND (i.expires_at IS NULL OR i.expires_at > ?)
        AND (i.max_uses IS NULL OR i.use_count < i.max_uses)
        AND e.status = 'active' AND e.ends_at > ? LIMIT 1`
  ).bind(tokenHash, now, now).first<{ inviteId: string; eventId: string; financeBookId: string; joinPolicy: "open" | "approval" }>();
  if (!invite) return jsonError("Ce lien d’invitation n’est plus valide.", 404);
  const existing = await runtime.DB.prepare(
    "SELECT status FROM event_members WHERE event_id = ? AND user_id = ? LIMIT 1"
  ).bind(invite.eventId, user.id).first<{ status: string }>();
  if (existing?.status === "active") return Response.json({ status: "active", eventId: invite.eventId });
  const status = invite.joinPolicy === "open" ? "active" : "pending";
  const memberId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    runtime.DB.prepare(
      `INSERT INTO event_members (id, event_id, user_id, role, status, requested_at, joined_at, approved_at)
       VALUES (?, ?, ?, 'participant', ?, ?, ?, ?)
       ON CONFLICT(event_id, user_id) DO UPDATE SET status = excluded.status, requested_at = excluded.requested_at,
         joined_at = excluded.joined_at, approved_at = excluded.approved_at`
    ).bind(memberId, invite.eventId, user.id, status, now, status === "active" ? now : null, status === "active" ? now : null),
    runtime.DB.prepare("UPDATE event_invites SET use_count = use_count + 1 WHERE id = ?").bind(invite.inviteId),
  ];
  if (status === "active") {
    statements.push(runtime.DB.prepare(
      "INSERT OR IGNORE INTO finance_participants (id, book_id, user_id, display_name_snapshot, created_at) VALUES (?, ?, ?, ?, ?)"
    ).bind(crypto.randomUUID(), invite.financeBookId, user.id, user.name, now));
  }
  await runtime.DB.batch(statements);
  return Response.json({ status, eventId: invite.eventId });
}
